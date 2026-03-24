/**
 * 数据解析模块单元测试
 */

import { resolve } from 'path';
import {
  parseDeptCSV,
  parseQCRecordsCSV,
  validateDeptData,
  validateQCRecords,
} from '../src/dataParser.js';

// 获取测试数据文件路径
const getDataPath = (filename: string): string => {
  return resolve(__dirname, '..', 'data', filename);
};

describe('dataParser', () => {
  describe('parseDeptCSV', () => {
    it('应该成功解析 sample-depts.csv', async () => {
      const result = await parseDeptCSV(getDataPath('sample-depts.csv'));

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(5);
      expect(result.parsedCount).toBe(5);

      // 验证第一个科室（急诊科）
      const dept = result.data![0];
      expect(dept.deptCode).toBe('D001');
      expect(dept.deptName).toBe('急诊科');
      expect(dept.deptType).toBe('临床');
      expect(dept.bedCount).toBe(80);
      expect(dept.staffCount).toBe(45);
      expect(dept.annualOutpatientVisits).toBe(156000);
      expect(dept.annualDischargedPatients).toBe(8200);
      expect(dept.averageLengthOfStay).toBe(5.2);
      expect(dept.bedUtilizationRate).toBe(96.5);
      expect(dept.director).toBe('张明');
      expect(dept.headNurse).toBe('李华');
      expect(dept.establishedYear).toBe(2005);
    });

    it('应该成功解析所有5个科室', async () => {
      const result = await parseDeptCSV(getDataPath('sample-depts.csv'));

      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(5);

      // 验证每个科室的 deptCode
      const deptCodes = result.data!.map((d) => d.deptCode);
      expect(deptCodes).toEqual(['D001', 'D002', 'D003', 'D004', 'D005']);

      // 验证科室名称
      const deptNames = result.data!.map((d) => d.deptName);
      expect(deptNames).toEqual([
        '急诊科',
        '重症医学科(ICU)',
        '心内科',
        '骨科',
        '儿科',
      ]);
    });

    it('文件不存在时应该返回错误', async () => {
      const result = await parseDeptCSV('/non/existent/file.csv');

      expect(result.success).toBe(false);
      expect(result.error).toContain('文件不存在');
    });

    it('CSV缺少必需字段时应该返回错误', async () => {
      // 创建一个临时文件，缺少必需字段
      const { writeFile, unlink } = await import('fs/promises');
      const tempPath = resolve(__dirname, 'temp-invalid-depts.csv');

      // 缺少 bedCount 和 staffCount 等必需字段
      const invalidCSV = 'deptCode,deptName\nD001,测试科室';
      await writeFile(tempPath, invalidCSV, 'utf-8');

      const result = await parseDeptCSV(tempPath);

      expect(result.success).toBe(false);
      expect(result.error).toContain('缺少必需字段');

      await unlink(tempPath);
    });

    it('CSV格式错误（无数据行）时应该返回错误', async () => {
      const { writeFile, unlink } = await import('fs/promises');
      const tempPath = resolve(__dirname, 'temp-empty-depts.csv');

      // 只有表头，没有数据行
      const emptyCSV = 'deptCode,deptName,deptType,bedCount,staffCount,annualOutpatientVisits,annualDischargedPatients,averageLengthOfStay,bedUtilizationRate';
      await writeFile(tempPath, emptyCSV, 'utf-8');

      const result = await parseDeptCSV(tempPath);

      expect(result.success).toBe(false);
      expect(result.error).toContain('CSV 文件格式错误');

      await unlink(tempPath);
    });
  });

  describe('parseQCRecordsCSV', () => {
    it('应该成功解析 sample-qc-records.csv', async () => {
      const result = await parseQCRecordsCSV(getDataPath('sample-qc-records.csv'));

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.length).toBe(22);
      expect(result.parsedCount).toBe(22);

      // 验证第一条记录
      const record = result.data![0];
      expect(record.recordId).toBe('R001');
      expect(record.deptCode).toBe('D001');
      expect(record.inspectionDate).toBe('2025-01-15');
      expect(record.inspectionType).toBe('月度');
      expect(record.clauseId).toBe('C001');
      expect(record.clauseName).toBe('危急值报告制度');
      expect(record.score).toBe(75);
      expect(record.fullScore).toBe(100);
      expect(record.deduction).toBe(25);
      expect(record.deductionReason).toBe('部分危急值超过规定时间报告');
      expect(record.inspector).toBe('甲检查员');
      expect(record.remediationStatus).toBe('已整改');
      expect(record.remediationDeadline).toBe('2025-02-01');
    });

    it('应该正确解析所有检查类型', async () => {
      const result = await parseQCRecordsCSV(getDataPath('sample-qc-records.csv'));

      expect(result.success).toBe(true);

      const inspectionTypes = [...new Set(result.data!.map((r) => r.inspectionType))];
      expect(inspectionTypes).toContain('月度');
      expect(inspectionTypes).toContain('季度');
      expect(inspectionTypes).toContain('专项检查');
      expect(inspectionTypes).toContain('飞行检查');
    });

    it('应该正确解析所有整改状态', async () => {
      const result = await parseQCRecordsCSV(getDataPath('sample-qc-records.csv'));

      expect(result.success).toBe(true);

      const statuses = [...new Set(result.data!.map((r) => r.remediationStatus))];
      expect(statuses).toContain('已整改');
      expect(statuses).toContain('整改中');
      expect(statuses).toContain('未整改');
    });

    it('应该正确解析22条记录覆盖所有科室', async () => {
      const result = await parseQCRecordsCSV(getDataPath('sample-qc-records.csv'));

      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(22);

      const deptCodes = [...new Set(result.data!.map((r) => r.deptCode))].sort();
      expect(deptCodes).toEqual(['D001', 'D002', 'D003', 'D004', 'D005']);
    });

    it('文件不存在时应该返回错误', async () => {
      const result = await parseQCRecordsCSV('/non/existent/file.csv');

      expect(result.success).toBe(false);
      expect(result.error).toContain('文件不存在');
    });

    it('CSV缺少必需字段时应该返回错误', async () => {
      const { writeFile, unlink } = await import('fs/promises');
      const tempPath = resolve(__dirname, 'temp-invalid-records.csv');

      // 缺少 score, fullScore 等必需字段
      const invalidCSV = 'recordId,deptCode,inspectionDate,inspectionType,clauseId\nR001,D001,2025-01-15,月度,C001';
      await writeFile(tempPath, invalidCSV, 'utf-8');

      const result = await parseQCRecordsCSV(tempPath);

      expect(result.success).toBe(false);
      expect(result.error).toContain('缺少必需字段');

      await unlink(tempPath);
    });

    it('CSV格式错误（无数据行）时应该返回错误', async () => {
      const { writeFile, unlink } = await import('fs/promises');
      const tempPath = resolve(__dirname, 'temp-empty-records.csv');

      // 只有表头，没有数据行
      const emptyCSV = 'recordId,deptCode,inspectionDate,inspectionType,clauseId,clauseName,score,fullScore,deduction,deductionReason,inspector,remediationStatus,remediationDeadline';
      await writeFile(tempPath, emptyCSV, 'utf-8');

      const result = await parseQCRecordsCSV(tempPath);

      expect(result.success).toBe(false);
      expect(result.error).toContain('CSV 文件格式错误');

      await unlink(tempPath);
    });

    it('无效的检查类型应该被忽略（容错处理）', async () => {
      const { writeFile, unlink } = await import('fs/promises');
      const tempPath = resolve(__dirname, 'temp-invalid-type.csv');

      // 包含无效的检查类型
      const invalidCSV = `recordId,deptCode,inspectionDate,inspectionType,clauseId,clauseName,score,fullScore,deduction,deductionReason,inspector,remediationStatus
R001,D001,2025-01-15,无效类型,C001,测试条款,100,100,0,无,测试员,已整改`;
      await writeFile(tempPath, invalidCSV, 'utf-8');

      const result = await parseQCRecordsCSV(tempPath);

      expect(result.success).toBe(false);
      expect(result.error).toContain('没有有效的数据行');

      await unlink(tempPath);
    });
  });

  describe('validateDeptData', () => {
    it('应该验证有效的科室数据返回 true', async () => {
      const result = await parseDeptCSV(getDataPath('sample-depts.csv'));

      expect(result.success).toBe(true);
      expect(validateDeptData(result.data!)).toBe(true);
    });

    it('空数组应该返回 false', () => {
      expect(validateDeptData([])).toBe(false);
    });

    it('非数组应该返回 false', () => {
      expect(validateDeptData(null as any)).toBe(false);
      expect(validateDeptData(undefined as any)).toBe(false);
    });

    it('缺少必需字段应该返回 false', () => {
      const invalidData = [
        {
          deptCode: 'D001',
          // 缺少 deptName
          deptType: '临床' as const,
          bedCount: 80,
          staffCount: 45,
          annualOutpatientVisits: 156000,
          annualDischargedPatients: 8200,
          averageLengthOfStay: 5.2,
          bedUtilizationRate: 96.5,
        },
      ];

      expect(validateDeptData(invalidData as any)).toBe(false);
    });

    it('无效的科室类型应该返回 false', () => {
      const invalidData = [
        {
          deptCode: 'D001',
          deptName: '测试科室',
          deptType: '无效类型' as any,
          bedCount: 80,
          staffCount: 45,
          annualOutpatientVisits: 156000,
          annualDischargedPatients: 8200,
          averageLengthOfStay: 5.2,
          bedUtilizationRate: 96.5,
        },
      ];

      expect(validateDeptData(invalidData as any)).toBe(false);
    });

    it('bedUtilizationRate 超出范围应该返回 false', () => {
      const invalidData = [
        {
          deptCode: 'D001',
          deptName: '测试科室',
          deptType: '临床' as const,
          bedCount: 80,
          staffCount: 45,
          annualOutpatientVisits: 156000,
          annualDischargedPatients: 8200,
          averageLengthOfStay: 5.2,
          bedUtilizationRate: 150, // 超出 0-100 范围
        },
      ];

      expect(validateDeptData(invalidData as any)).toBe(false);
    });

    it('负数的 bedUtilizationRate 应该返回 false', () => {
      const invalidData = [
        {
          deptCode: 'D001',
          deptName: '测试科室',
          deptType: '临床' as const,
          bedCount: 80,
          staffCount: 45,
          annualOutpatientVisits: 156000,
          annualDischargedPatients: 8200,
          averageLengthOfStay: 5.2,
          bedUtilizationRate: -10, // 负数
        },
      ];

      expect(validateDeptData(invalidData as any)).toBe(false);
    });

    it('数值字段类型错误应该返回 false', () => {
      const invalidData = [
        {
          deptCode: 'D001',
          deptName: '测试科室',
          deptType: '临床' as const,
          bedCount: '80' as any, // 应该是 number
          staffCount: 45,
          annualOutpatientVisits: 156000,
          annualDischargedPatients: 8200,
          averageLengthOfStay: 5.2,
          bedUtilizationRate: 96.5,
        },
      ];

      expect(validateDeptData(invalidData as any)).toBe(false);
    });
  });

  describe('validateQCRecords', () => {
    it('应该验证有效的质控记录返回 true', async () => {
      const result = await parseQCRecordsCSV(getDataPath('sample-qc-records.csv'));

      expect(result.success).toBe(true);
      expect(validateQCRecords(result.data!)).toBe(true);
    });

    it('空数组应该返回 false', () => {
      expect(validateQCRecords([])).toBe(false);
    });

    it('非数组应该返回 false', () => {
      expect(validateQCRecords(null as any)).toBe(false);
      expect(validateQCRecords(undefined as any)).toBe(false);
    });

    it('缺少必需字段应该返回 false', () => {
      const invalidData = [
        {
          recordId: 'R001',
          deptCode: 'D001',
          inspectionDate: '2025-01-15',
          // 缺少 clauseId
          inspectionType: '月度' as const,
          clauseName: '测试条款',
          score: 100,
          fullScore: 100,
          deduction: 0,
          deductionReason: '无',
          inspector: '测试员',
          remediationStatus: '已整改' as const,
        },
      ];

      expect(validateQCRecords(invalidData as any)).toBe(false);
    });

    it('score 超过 fullScore 应该返回 false', () => {
      const invalidData = [
        {
          recordId: 'R001',
          deptCode: 'D001',
          inspectionDate: '2025-01-15',
          inspectionType: '月度' as const,
          clauseId: 'C001',
          clauseName: '测试条款',
          score: 150, // 超过 fullScore
          fullScore: 100,
          deduction: 0,
          deductionReason: '无',
          inspector: '测试员',
          remediationStatus: '已整改' as const,
        },
      ];

      expect(validateQCRecords(invalidData as any)).toBe(false);
    });

    it('无效的检查类型应该返回 false', () => {
      const invalidData = [
        {
          recordId: 'R001',
          deptCode: 'D001',
          inspectionDate: '2025-01-15',
          inspectionType: '无效类型' as any,
          clauseId: 'C001',
          clauseName: '测试条款',
          score: 100,
          fullScore: 100,
          deduction: 0,
          deductionReason: '无',
          inspector: '测试员',
          remediationStatus: '已整改' as const,
        },
      ];

      expect(validateQCRecords(invalidData as any)).toBe(false);
    });

    it('无效的整改状态应该返回 false', () => {
      const invalidData = [
        {
          recordId: 'R001',
          deptCode: 'D001',
          inspectionDate: '2025-01-15',
          inspectionType: '月度' as const,
          clauseId: 'C001',
          clauseName: '测试条款',
          score: 100,
          fullScore: 100,
          deduction: 0,
          deductionReason: '无',
          inspector: '测试员',
          remediationStatus: '无效状态' as any,
        },
      ];

      expect(validateQCRecords(invalidData as any)).toBe(false);
    });

    it('数值字段类型错误应该返回 false', () => {
      const invalidData = [
        {
          recordId: 'R001',
          deptCode: 'D001',
          inspectionDate: '2025-01-15',
          inspectionType: '月度' as const,
          clauseId: 'C001',
          clauseName: '测试条款',
          score: '100' as any, // 应该是 number
          fullScore: 100,
          deduction: 0,
          deductionReason: '无',
          inspector: '测试员',
          remediationStatus: '已整改' as const,
        },
      ];

      expect(validateQCRecords(invalidData)).toBe(false);
    });
  });
});