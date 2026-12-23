import { createRecordAsync } from '../internal/data/core/api/createRecord';
import { deleteFileOrImageFromRecord } from '../internal/data/core/api/deleteFileOrImageFromRecord';
import { deleteRecordAsync } from '../internal/data/core/api/deleteRecord';
import { downloadFileFromRecord } from '../internal/data/core/api/downloadFileFromRecord';
import { downloadImageFromRecord } from '../internal/data/core/api/downloadImageFromRecord';
import { executeAsync } from '../internal/data/core/api/execute';
import { retrieveMultipleRecordsAsync } from '../internal/data/core/api/retrieveMultipleRecords';
import { retrieveRecordAsync } from '../internal/data/core/api/retrieveRecord';
import { updateRecordAsync } from '../internal/data/core/api/updateRecord';
import { uploadFileToRecord } from '../internal/data/core/api/uploadRecord';

let _dataOperationExecutor;
export function getDataOperationExecutor() {
    return _dataOperationExecutor;
}
export function setDataOperationExecutor(dataOperationExecutorOverride) {
    _dataOperationExecutor = dataOperationExecutorOverride;
}

function getOriginalClient(dataSourcesInfo) {
    return {
        createRecordAsync: (tableName, record) => {
            return createRecordAsync(dataSourcesInfo, tableName, record);
        },
        deleteRecordAsync: (tableName, recordId) => {
            return deleteRecordAsync(dataSourcesInfo, tableName, recordId);
        },
        executeAsync: (operation) => {
            return executeAsync(dataSourcesInfo, operation);
        },
        retrieveMultipleRecordsAsync: (tableName, options) => {
            return retrieveMultipleRecordsAsync(dataSourcesInfo, tableName, options);
        },
        retrieveRecordAsync: (tableName, recordId, options) => {
            return retrieveRecordAsync(dataSourcesInfo, tableName, recordId, options);
        },
        updateRecordAsync: (tableName, recordId, changes) => {
            return updateRecordAsync(dataSourcesInfo, tableName, recordId, changes);
        },
        uploadFileToRecord: (tableName, recordId, columnName, fileName, data) => {
            return uploadFileToRecord(dataSourcesInfo, tableName, recordId, columnName, fileName, data);
        },
        downloadFileFromRecord: (tableName, recordId, columnName) => {
            return downloadFileFromRecord(dataSourcesInfo, tableName, recordId, columnName);
        },
        downloadImageFromRecord: (tableName, recordId, columnName, fullSize) => {
            return downloadImageFromRecord(dataSourcesInfo, tableName, recordId, columnName, fullSize);
        },
        deleteFileOrImageFromRecord: (tableName, recordId, columnName) => {
            return deleteFileOrImageFromRecord(dataSourcesInfo, tableName, recordId, columnName);
        },
    };
}

const tableMap = {
  'Student': { index: 0, key: 'cr69a_student2id' },
  'Skill': { index: 1, key: 'cr69a_skill2id' },
  'StudentSkill': { index: 2, key: 'cr69a_studentskill2id' },
  'PlacementDrive': { index: 3, key: 'cr69a_placementdrive2id' },
  'DriveRequirement': { index: 4, key: 'cr69a_driverequirementid' },
  'EligibilityCriteria': { index: 5, key: 'cr69a_eligibilitycriteria1id' },
  'Notification': { index: 6, key: 'cr69a_notification2id' },
  'DriveApplication': { index: 7, key: 'cr69a_driveapplicationid' }
};

const choicePrefixes = {
  'departmentKey': 'DepartmentKey',
  'yearKey': 'YearKey',
  'roleKey': 'RoleKey',
  'statusKey': 'StatusKey',
  'proficiencyKey': 'ProficiencyKey',
  'minimumProficiencyKey': 'MinimumProficiencyKey',
  'notificationTypeKey': 'NotificationTypeKey',
  'targetAudienceKey': 'TargetAudienceKey'
};

const mappings = {
  'Student': {
    'cr69a_name': 'name1',
    'cr69a_rollnumber': 'rollNumber',
    'cr69a_email': 'email',
    'cr69a_department': 'departmentKey',
    'cr69a_year': 'yearKey',
    'cr69a_cgpa': 'cGPA',
    'cr69a_readinessscore': 'readinessScore',
    'cr69a_role': 'roleKey',
    'cr69a_profileimage': 'profileImage',
    'cr69a_student2id': 'id'
  },
  'Skill': {
    'cr69a_name': 'name1',
    'cr69a_category': 'categoryKey',
    'cr69a_istrending': 'isTrending',
    'cr69a_demandweight': 'demandWeight',
    'cr69a_skill2id': 'id'
  },
  'StudentSkill': {
    'cr69a_studentskillname': 'studentSkillName',
    'cr69a_Student@odata.bind': 'student',
    'cr69a_Skill@odata.bind': 'skill',
    'cr69a_proficiency': 'proficiencyKey',
    'cr69a_verified': 'verified',
    'cr69a_studentskill2id': 'id'
  },
  'PlacementDrive': {
    'cr69a_companyname': 'companyName',
    'cr69a_companylogo': 'companyLogo',
    'cr69a_jobrole': 'jobRole',
    'cr69a_description': 'description',
    'cr69a_packagelpa': 'packageLPA',
    'cr69a_drivedate': 'driveDate',
    'cr69a_applicationdeadline': 'applicationDeadline',
    'cr69a_status': 'statusKey',
    'cr69a_location': 'location',
    'cr69a_openings': 'openings',
    'cr69a_placementdrive2id': 'id'
  },
  'DriveRequirement': {
    'cr69a_driverequirementid': 'id',
    'cr69a_requirementname': 'requirementName',
    'cr69a_PlacementDrive@odata.bind': 'placementDrive',
    'cr69a_Skill@odata.bind': 'skill',
    'cr69a_minimumproficiency': 'minimumProficiencyKey',
    'cr69a_ismandatory': 'isMandatory'
  },
  'EligibilityCriteria': {
    'cr69a_criterianame': 'criteriaName',
    'cr69a_PlacementDrive@odata.bind': 'placementDrive',
    'cr69a_minimumcgpa': 'minimumCGPA',
    'cr69a_alloweddepartments': 'allowedDepartments',
    'cr69a_allowedyears': 'allowedYears',
    'cr69a_maximumbacklogs': 'maximumBacklogs',
    'cr69a_eligibilitycriteria1id': 'id'
  },
  'Notification': {
    'cr69a_title': 'title',
    'cr69a_message': 'message',
    'cr69a_notificationtype': 'notificationTypeKey',
    'cr69a_targetaudience': 'targetAudienceKey',
    'cr69a_createdat': 'createdAt',
    'cr69a_isread': 'isRead',
    'cr69a_Student@odata.bind': 'student',
    'cr69a_notification2id': 'id'
  },
  'DriveApplication': {
    'cr69a_driveapplicationid': 'id',
    'cr69a_applicationname': 'applicationName',
    'cr69a_Student@odata.bind': 'student',
    'cr69a_PlacementDrive@odata.bind': 'placementDrive',
    'cr69a_appliedat': 'appliedAt',
    'cr69a_status': 'statusKey'
  }
};

let dbInitialized = false;
let inMemoryDB = null;

function initDB() {
  if (dbInitialized) return;
  const dbData = window.mockDatabase;
  if (!dbData) {
    console.warn("window.mockDatabase is not defined! Using fallback empty DB.");
    inMemoryDB = { inMemoryTables: [
      { data: [] }, { data: [] }, { data: [] }, { data: [] },
      { data: [] }, { data: [] }, { data: [] }, { data: [] }
    ] };
  } else {
    inMemoryDB = JSON.parse(JSON.stringify(dbData));
  }
  dbInitialized = true;
}

function findRawRecord(tableName, id) {
  initDB();
  const tInfo = tableMap[tableName];
  if (!tInfo) return null;
  const table = inMemoryDB.inMemoryTables[tInfo.index];
  return table.data.find(r => r[tInfo.key] === id || r.id === id);
}

function dbToModel(tableName, rawRecord) {
  if (!rawRecord) return null;
  const mapping = mappings[tableName];
  const model = {};
  
  const tInfo = tableMap[tableName];
  model.id = rawRecord[tInfo.key] || rawRecord.id;

  for (const [dbKey, modelKey] of Object.entries(mapping)) {
    let value = rawRecord[dbKey];
    
    if (choicePrefixes[modelKey] && typeof value === 'number') {
      value = choicePrefixes[modelKey] + (value % 10);
    }
    
    if (dbKey.includes('@odata.bind') && typeof value === 'string') {
      const guidMatch = value.match(/\(([^)]+)\)/);
      const targetId = guidMatch ? guidMatch[1] : null;
      if (targetId) {
        if (dbKey.includes('Student')) {
          const studentRecord = findRawRecord('Student', targetId);
          value = studentRecord ? { id: targetId, name1: studentRecord.cr69a_name } : { id: targetId, name1: '' };
        } else if (dbKey.includes('Skill')) {
          const skillRecord = findRawRecord('Skill', targetId);
          value = skillRecord ? { id: targetId, name1: skillRecord.cr69a_name } : { id: targetId, name1: '' };
        } else if (dbKey.includes('PlacementDrive')) {
          const driveRecord = findRawRecord('PlacementDrive', targetId);
          value = driveRecord ? { id: targetId, companyName: driveRecord.cr69a_companyname } : { id: targetId, companyName: '' };
        }
      } else {
        value = null;
      }
    }
    
    model[modelKey] = value;
  }
  return model;
}

function modelToDb(tableName, model) {
  if (!model) return null;
  const mapping = mappings[tableName];
  const tInfo = tableMap[tableName];
  const rawRecord = {};
  
  if (model.id) {
    rawRecord[tInfo.key] = model.id;
  }

  for (const [dbKey, modelKey] of Object.entries(mapping)) {
    if (model[modelKey] === undefined) continue;
    let value = model[modelKey];

    if (choicePrefixes[modelKey] && typeof value === 'string') {
      const idx = parseInt(value.replace(/^[a-zA-Z]+/, ""), 10);
      value = 372620000 + (isNaN(idx) ? 0 : idx);
    }

    if (dbKey.includes('@odata.bind') && value && typeof value === 'object' && value.id) {
      if (dbKey.includes('Student')) {
        value = `/cr69a_student2s(${value.id})`;
      } else if (dbKey.includes('Skill')) {
        value = `/cr69a_skill2s(${value.id})`;
      } else if (dbKey.includes('PlacementDrive')) {
        value = `/cr69a_placementdrive2s(${value.id})`;
      }
    }

    rawRecord[dbKey] = value;
  }
  return rawRecord;
}

function getMockClient() {
  return {
    retrieveMultipleRecordsAsync: async (tableName, options) => {
      initDB();
      const tInfo = tableMap[tableName];
      if (!tInfo) {
        return { success: false, error: new Error(`Table ${tableName} not found in mock database`) };
      }
      const table = inMemoryDB.inMemoryTables[tInfo.index];
      const records = table.data.map(r => dbToModel(tableName, r));
      return { success: true, data: records };
    },

    retrieveRecordAsync: async (tableName, recordId, options) => {
      initDB();
      const tInfo = tableMap[tableName];
      if (!tInfo) {
        return { success: false, error: new Error(`Table ${tableName} not found in mock database`) };
      }
      const raw = findRawRecord(tableName, recordId);
      if (!raw) {
        return { success: false, error: new Error(`Record ${recordId} not found in ${tableName}`) };
      }
      return { success: true, data: dbToModel(tableName, raw) };
    },

    createRecordAsync: async (tableName, record) => {
      initDB();
      const tInfo = tableMap[tableName];
      if (!tInfo) {
        return { success: false, error: new Error(`Table ${tableName} not found in mock database`) };
      }
      const table = inMemoryDB.inMemoryTables[tInfo.index];
      
      const newId = crypto.randomUUID ? crypto.randomUUID() : 'id_' + Math.random().toString(36).substring(2, 9);
      const newRecordModel = { ...record, id: newId };
      const raw = modelToDb(tableName, newRecordModel);
      
      table.data.push(raw);
      return { success: true, data: newRecordModel };
    },

    updateRecordAsync: async (tableName, recordId, changes) => {
      initDB();
      const tInfo = tableMap[tableName];
      if (!tInfo) {
        return { success: false, error: new Error(`Table ${tableName} not found in mock database`) };
      }
      const table = inMemoryDB.inMemoryTables[tInfo.index];
      const idx = table.data.findIndex(r => r[tInfo.key] === recordId || r.id === recordId);
      if (idx === -1) {
        return { success: false, error: new Error(`Record ${recordId} not found in ${tableName}`) };
      }
      
      const existingModel = dbToModel(tableName, table.data[idx]);
      const updatedModel = { ...existingModel, ...changes };
      table.data[idx] = modelToDb(tableName, updatedModel);
      
      return { success: true, data: updatedModel };
    },

    deleteRecordAsync: async (tableName, recordId) => {
      initDB();
      const tInfo = tableMap[tableName];
      if (!tInfo) {
        return { success: false, error: new Error(`Table ${tableName} not found in mock database`) };
      }
      const table = inMemoryDB.inMemoryTables[tInfo.index];
      const idx = table.data.findIndex(r => r[tInfo.key] === recordId || r.id === recordId);
      if (idx === -1) {
        return { success: false, error: new Error(`Record ${recordId} not found in ${tableName}`) };
      }
      table.data.splice(idx, 1);
      return { success: true };
    },

    executeAsync: async (operation) => {
      return { success: true, data: null };
    },

    uploadFileToRecord: async () => ({ success: true }),
    downloadFileFromRecord: async () => ({ success: true, data: new Uint8Array() }),
    downloadImageFromRecord: async () => ({ success: true, data: new Uint8Array() }),
    deleteFileOrImageFromRecord: async () => ({ success: true })
  };
}

export function getClient(dataSourcesInfo = {}) {
    if (window.parent !== window && window.location.search.includes('_localConnectionUrl')) {
        return getOriginalClient(dataSourcesInfo);
    }
    return getMockClient();
}