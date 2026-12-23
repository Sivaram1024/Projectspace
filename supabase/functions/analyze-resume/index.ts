import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import pdfParse from 'npm:pdf-parse@1.1.1';
import mammoth from 'npm:mammoth@1.8.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface AnalysisRequestBody {
  resume_id?: string;
  storage_path?: string;
  resume_text?: string;
  target_role: string;
  student_id?: string;
  file_name?: string;
}

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing Authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // 1. Authenticate user from JWT token
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized user session' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body: AnalysisRequestBody = await req.json();
    const { resume_id, storage_path, resume_text: providedText, target_role, student_id: providedStudentId, file_name: providedFileName } = body;

    if (!target_role || target_role.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: 'Target role is required for role-specific analysis' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify resume ownership when resume_id is a valid UUID
    let resolvedFileName = providedFileName || '';
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (resume_id && uuidRegex.test(resume_id)) {
      const { data: resumeRow, error: resumeErr } = await supabase
        .from('resumes')
        .select('id, auth_user_id, file_name')
        .eq('id', resume_id)
        .maybeSingle();

      if (!resumeErr && resumeRow && resumeRow.auth_user_id !== user.id) {
        return new Response(
          JSON.stringify({ error: 'Forbidden: resume does not belong to authenticated user' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
      if (resumeRow?.file_name && !resolvedFileName) {
        resolvedFileName = resumeRow.file_name;
      }
    }

    // 2. Resolve student_id securely from public.students
    let studentId = providedStudentId || user.id;
    try {
      const { data: studentData } = await supabase
        .from('students')
        .select('id')
        .eq('auth_user_id', user.id)
        .maybeSingle();

      if (studentData?.id) {
        studentId = studentData.id;
      }
    } catch (lookupErr: any) {
      console.warn('[AnalyzeResume] Student lookup notice:', lookupErr?.message);
    }

    // 3. Text Extraction (Server-side priority if storage path is provided)
    let extractedText = providedText || '';

    if (storage_path && (!extractedText || extractedText.length < 50)) {
      try {
        const { data: fileData, error: downloadError } = await supabase.storage
          .from('resumes')
          .download(storage_path);

        if (!downloadError && fileData) {
          const arrayBuffer = await fileData.arrayBuffer();
          const ext = storage_path.toLowerCase().substring(storage_path.lastIndexOf('.'));

          if (ext === '.pdf') {
            const pdfBuffer = new Uint8Array(arrayBuffer);
            const parsedPdf = await pdfParse(pdfBuffer);
            extractedText = parsedPdf.text || extractedText;
          } else if (ext === '.docx' || ext === '.doc') {
            const parsedDocx = await mammoth.extractRawText({ buffer: new Uint8Array(arrayBuffer) as any });
            extractedText = parsedDocx.value || extractedText;
          } else {
            const decoder = new TextDecoder('utf-8');
            extractedText = decoder.decode(arrayBuffer);
          }
        }
      } catch (extractErr: any) {
        console.warn('[AnalyzeResume] Server-side storage extraction notice:', extractErr?.message);
      }
    }

    if (!extractedText || extractedText.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: 'Could not extract textual content from resume.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // 4. LLM Analysis via Gemini API
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') || Deno.env.get('PALM_API_KEY');
    const geminiModel = Deno.env.get('GEMINI_MODEL') || 'gemini-1.5-pro';

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY secret is not configured on the server.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const systemInstruction = `You are an expert technical recruiter, hiring manager, and AI resume reviewer evaluating a candidate's resume specifically for the target role: "${target_role}".

CRITICAL INSTRUCTIONS:
1. Do NOT assume Data Scientist or any default role. You are strictly evaluating for the target role: "${target_role}".
2. Identify the 7 to 10 essential skills, frameworks, tools, and competencies required for a modern "${target_role}".
3. Assign each required skill an integer weight (between 5 and 25) such that the sum of all skill weights equals exactly 100.
4. STRICT SKILL MATCHING RULES:
   - Evaluate each required skill strictly against the candidate resume text.
   - Mark status as "matched" ONLY if the resume provides direct, credible evidence that the candidate possesses and has used that skill.
   - Mark status as "partial" if the resume shows related/transferable knowledge but lacks direct evidence of the required skill.
   - Mark status as "missing" if the resume contains no evidence for that skill.
   - Do NOT mark a skill as "matched" simply because a related technology exists. Examples:
     * Resume contains "React.js" -> do NOT mark "React Native" as matched.
     * Resume contains "Java" -> do NOT mark "Kotlin" as matched.
     * Resume contains "JavaScript" -> do NOT mark "TypeScript" as matched.
     * Resume contains "SQL" -> do NOT mark "Apache Spark" as matched.
     * Resume contains "HTML/CSS" -> do NOT mark "Tailwind CSS" as matched unless explicitly mentioned.
5. Provide actionable, role-specific strengths, weaknesses, and recommendations for bridging the gap.

Return ONLY valid JSON matching this exact structure without markdown backticks or commentary:
{
  "skills": [
    {
      "name": "<Skill Name>",
      "category": "<Programming | Framework | Database | Cloud/DevOps | Tools | Soft Skills | Architecture | Analytics | Design>",
      "weight": <number 5-25, total sum across all skills must be 100>,
      "status": "<matched | missing | partial>",
      "evidence": "<exact quote or context from resume if matched/partial, empty string if missing>"
    }
  ],
  "strengths": ["<strength 1>", "<strength 2>", ...],
  "weaknesses": ["<weakness 1>", "<weakness 2>", ...],
  "missing_skills": ["<missing skill 1>", "<missing skill 2>", ...],
  "recommendations": ["<actionable recommendation 1>", ...],
  "analysis": {
    "technical_skills_evaluation": "<string>",
    "experience_evaluation": "<string>",
    "projects_evaluation": "<string>",
    "education_evaluation": "<string>"
  }
}`;

    const promptText = `${systemInstruction}\n\nTarget Role: ${target_role}\n\nCandidate Resume Text:\n${extractedText.substring(0, 9000)}`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${geminiApiKey}`;

    const geminiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!geminiRes.ok) {
      const errText = await geminiRes.text();
      console.error('[AnalyzeResume] Gemini API Error:', errText);
      throw new Error(`LLM Analysis service returned status ${geminiRes.status}`);
    }

    const geminiData = await geminiRes.json();
    const rawOutput = geminiData.candidates?.[0]?.content?.parts?.[0]?.text || '{}';

    let parsedResult: any = {};
    try {
      const cleanedJson = rawOutput.replace(/```json/gi, '').replace(/```/gi, '').trim();
      parsedResult = JSON.parse(cleanedJson);
    } catch (parseErr: any) {
      console.error('[AnalyzeResume] JSON parse failure:', parseErr?.message, 'Raw text:', rawOutput);
      parsedResult = {
        skills: [],
        strengths: ['Resume text processed.'],
        weaknesses: ['Could not parse structured skill breakdown.'],
        missing_skills: [],
        recommendations: ['Ensure resume contains clear section headers.'],
        analysis: {},
      };
    }

    // 5. Authoritative Weighted Score Calculation (Do NOT trust raw LLM score)
    const rawSkills: any[] = Array.isArray(parsedResult.skills) ? parsedResult.skills : [];
    const skillsList = rawSkills.map((item: any) => {
      if (typeof item === 'string') {
        return {
          name: item,
          category: 'Technical',
          weight: 10,
          status: 'matched' as const,
          evidence: '',
        };
      }
      const statusRaw = String(item.status || 'missing').toLowerCase();
      const status = statusRaw === 'matched' ? 'matched' : (statusRaw === 'partial' ? 'partial' : 'missing');
      return {
        name: String(item.name || '').trim(),
        category: String(item.category || 'Technical'),
        weight: Math.max(1, Math.round(Number(item.weight) || 10)),
        status,
        evidence: String(item.evidence || ''),
      };
    }).filter((s) => s.name.length > 0);

    const totalWeight = skillsList.reduce((sum, s) => sum + s.weight, 0) || 100;
    const matchedWeight = skillsList
      .filter((s) => s.status === 'matched')
      .reduce((sum, s) => sum + s.weight, 0);

    let calculatedScore = totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;
    calculatedScore = Math.max(0, Math.min(100, isNaN(calculatedScore) ? 0 : calculatedScore));

    // Strict validation: If any required skill is missing or partial, score cannot be 100
    const hasMissingOrPartial = skillsList.some((s) => s.status === 'missing' || s.status === 'partial');
    if (hasMissingOrPartial && calculatedScore >= 100) {
      calculatedScore = 99;
    }
    if (skillsList.length === 0) {
      calculatedScore = 0;
    }

    // Build comprehensive missing skills list
    const missingSkillNamesFromList = skillsList
      .filter((s) => s.status === 'missing' || s.status === 'partial')
      .map((s) => s.name);
    const extraMissing = Array.isArray(parsedResult.missing_skills) ? parsedResult.missing_skills : [];
    const missingSkills = Array.from(new Set([...missingSkillNamesFromList, ...extraMissing]));

    const now = new Date().toISOString();
    const recordPayload = {
      resume_id: resume_id || null,
      auth_user_id: user.id,
      student_id: studentId,
      target_role,
      score: calculatedScore,
      skills: skillsList.filter((s) => s.status === 'matched').map((s) => s.name),
      missing_skills: missingSkills,
      strengths: Array.isArray(parsedResult.strengths) ? parsedResult.strengths : [],
      weaknesses: Array.isArray(parsedResult.weaknesses) ? parsedResult.weaknesses : [],
      recommendations: Array.isArray(parsedResult.recommendations) ? parsedResult.recommendations : [],
      analysis_data: {
        weightedSkills: skillsList,
        matchedWeight,
        totalWeight,
        evaluation: parsedResult.analysis || {},
        file_name: resolvedFileName || undefined,
      },
      status: 'completed',
      error_message: null,
      analyzed_at: now,
      created_at: now,
      updated_at: now,
    };

    // 6. Database Insert into public.resume_analyses (fall back to composite key update if 23505)
    let dbRecord: any = { ...recordPayload, file_name: resolvedFileName || undefined };
    try {
      const { data: dbData, error: dbError } = await supabase
        .from('resume_analyses')
        .insert([recordPayload])
        .select('*')
        .maybeSingle();

      if (!dbError && dbData) {
        dbRecord = { ...dbData, file_name: resolvedFileName || dbData.analysis_data?.file_name };
      } else if (dbError?.code === '23505' && resume_id) {
        const { data: updatedData, error: updateErr } = await supabase
          .from('resume_analyses')
          .update({
            score: recordPayload.score,
            skills: recordPayload.skills,
            missing_skills: recordPayload.missing_skills,
            strengths: recordPayload.strengths,
            weaknesses: recordPayload.weaknesses,
            recommendations: recordPayload.recommendations,
            analysis_data: recordPayload.analysis_data,
            status: 'completed',
            error_message: null,
            analyzed_at: now,
            updated_at: now,
          })
          .eq('auth_user_id', user.id)
          .eq('resume_id', resume_id)
          .eq('target_role', target_role)
          .select('*')
          .maybeSingle();

        if (!updateErr && updatedData) {
          dbRecord = { ...updatedData, file_name: resolvedFileName || updatedData.analysis_data?.file_name };
        } else if (updateErr) {
          console.warn('[AnalyzeResume] Composite update notice:', updateErr.message);
        }
      } else if (dbError) {
        console.warn('[AnalyzeResume] Database insert notice:', dbError.message);
      }
    } catch (insertErr: any) {
      console.warn('[AnalyzeResume] Database insert error:', insertErr?.message);
    }

    return new Response(JSON.stringify(dbRecord), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('[AnalyzeResume] Fatal function error:', err?.message);
    return new Response(
      JSON.stringify({ error: err?.message || 'Failed to process resume analysis.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
