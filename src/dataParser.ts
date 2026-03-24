/**
 * CSV 数据解析模块
 * CSV Data Parser Module
 */

import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { resolve } from 'path';
import type { DeptData, QCRecord, ParseResult, DeptType } from './types.js';

// ==================== 科室数据解析 ====================

/**
 * 解析科室数据 CSV 文件
 */
export async function parseDeptCSV(filePath: string): Promise<ParseResult<DeptData[]>> {
  try {
    // 检查文件是否存在
    const resolvedPath = resolve(filePath);
    if (!existsSync(resolvedPath)) {
      return {
        success: false,
        error: `文件不存在: ${filePath}`,
      };
    }

    // 读取文件内容
    const content = await readFile(resolvedPath, 'utf-8');
    const lines = content.trim().split('\n');

    if (lines.length < 2) {
      return {
        success: false,
        error: 'CSV 文件格式错误：缺少数据行',
      };
    }

    // 解析表头
    const headers = parseCSVLine(lines[0]);
    const requiredFields = [
      'deptCode',
      'deptName',
      'deptType',
      'bedCount',
      'staffCount',
      'annualOutpatientVisits',
      'annualDischargedPatients',
      'averageLengthOfStay',
      'bedUtilizationRate',
    ];

    // 验证必需字段
    const missingFields = requiredFields.filter(
      (field) => !headers.includes(field)
    );
    if (missingFields.length > 0) {
      return {
        success: false,
        error: `CSV 文件缺少必需字段: ${missingFields.join(', ')}`,
      };
    }

    // 解析数据行
    const deptDataList: DeptData[] = [];
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = parseCSVLine(line);
      const row: Record<string, string> = {};

      headers.forEach((header, index) => {
        row[header] = values[index] || '';
      });

      try {
        const deptData = mapToDeptData(row);
        deptDataList.push(deptData);
      } catch (err) {
        errors.push(`第 ${i + 1} 行解析错误: ${(err as Error).message}`);
      }
    }

    if (deptDataList.length === 0) {
      return {
        success: false,
        error: `没有有效的数据行: ${errors.join('; ')}`,
      };
    }

    return {
      success: true,
      data: deptDataList,
      parsedCount: deptDataList.length,
    };
  } catch (err) {
    return {
      success: false,
      error: `读取文件失败: ${(err as Error).message}`,
    };
  }
}

/**
 * 将 CSV 行映射到 DeptData 对象
 */
function mapToDeptData(row: Record<string, string>): DeptData {
  const deptType = row.deptType as DeptType;
  if (!['临床', '医技', '护理', '行政', '后勤'].includes(deptType)) {
    throw new Error(`无效的科室类型: ${deptType}`);
  }

  return {
    deptCode: row.deptCode,
    deptName: row.deptName,
    deptType,
    bedCount: parseIntOrDefault(row.bedCount, 0),
    staffCount: parseIntOrDefault(row.staffCount, 0),
    annualOutpatientVisits: parseIntOrDefault(row.annualOutpatientVisits, 0),
    annualDischargedPatients: parseIntOrDefault(row.annualDischargedPatients, 0),
    averageLengthOfStay: parseFloatOrDefault(row.averageLengthOfStay, 0),
    bedUtilizationRate: parseFloatOrDefault(row.bedUtilizationRate, 0),
    director: row.director || '',
    headNurse: row.headNurse || '',
    establishedYear: parseIntOrDefault(row.establishedYear, new Date().getFullYear()),
    remark: row.remark,
  };
}

// ==================== 质控记录解析 ====================

/**
 * 解析质控记录 CSV 文件
 */
export async function parseQCRecordsCSV(
  filePath: string
): Promise<ParseResult<QCRecord[]>> {
  try {
    // 检查文件是否存在
    const resolvedPath = resolve(filePath);
    if (!existsSync(resolvedPath)) {
      return {
        success: false,
        error: `文件不存在: ${filePath}`,
      };
    }

    // 读取文件内容
    const content = await readFile(resolvedPath, 'utf-8');
    const lines = content.trim().split('\n');

    if (lines.length < 2) {
      return {
        success: false,
        error: 'CSV 文件格式错误：缺少数据行',
      };
    }

    // 解析表头
    const headers = parseCSVLine(lines[0]);
    const requiredFields = [
      'recordId',
      'deptCode',
      'inspectionDate',
      'inspectionType',
      'clauseId',
      'clauseName',
      'score',
      'fullScore',
      'deduction',
      'deductionReason',
      'inspector',
      'remediationStatus',
    ];

    // 验证必需字段
    const missingFields = requiredFields.filter(
      (field) => !headers.includes(field)
    );
    if (missingFields.length > 0) {
      return {
        success: false,
        error: `CSV 文件缺少必需字段: ${missingFields.join(', ')}`,
      };
    }

    // 解析数据行
    const qcRecords: QCRecord[] = [];
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const values = parseCSVLine(line);
      const row: Record<string, string> = {};

      headers.forEach((header, index) => {
        row[header] = values[index] || '';
      });

      try {
        const record = mapToQCRecord(row);
        qcRecords.push(record);
      } catch (err) {
        errors.push(`第 ${i + 1} 行解析错误: ${(err as Error).message}`);
      }
    }

    if (qcRecords.length === 0) {
      return {
        success: false,
        error: `没有有效的数据行: ${errors.join('; ')}`,
      };
    }

    return {
      success: true,
      data: qcRecords,
      parsedCount: qcRecords.length,
    };
  } catch (err) {
    return {
      success: false,
      error: `读取文件失败: ${(err as Error).message}`,
    };
  }
}

/**
 * 将 CSV 行映射到 QCRecord 对象
 */
function mapToQCRecord(row: Record<string, string>): QCRecord {
  const inspectionType = row.inspectionType;
  const validInspectionTypes = [
    '月度',
    '季度',
    '年度',
    '飞行检查',
    '专项检查',
  ];
  if (!validInspectionTypes.includes(inspectionType)) {
    throw new Error(`无效的检查类型: ${inspectionType}`);
  }

  const remediationStatus = row.remediationStatus;
  const validStatuses = ['已整改', '整改中', '未整改'];
  if (!validStatuses.includes(remediationStatus)) {
    throw new Error(`无效的整改状态: ${remediationStatus}`);
  }

  return {
    recordId: row.recordId,
    deptCode: row.deptCode,
    inspectionDate: row.inspectionDate,
    inspectionType: inspectionType as QCRecord['inspectionType'],
    clauseId: row.clauseId,
    clauseName: row.clauseName,
    score: parseFloatOrDefault(row.score, 0),
    fullScore: parseFloatOrDefault(row.fullScore, 100),
    deduction: parseFloatOrDefault(row.deduction, 0),
    deductionReason: row.deductionReason,
    inspector: row.inspector,
    remediationStatus: remediationStatus as QCRecord['remediationStatus'],
    remediationDeadline: row.remediationDeadline,
  };
}

// ==================== 数据校验 ====================

/**
 * 校验科室数据
 */
export function validateDeptData(data: DeptData[]): boolean {
  if (!Array.isArray(data) || data.length === 0) {
    return false;
  }

  for (const dept of data) {
    // 检查必需字段
    if (!dept.deptCode || !dept.deptName) {
      return false;
    }

    // 检查数值字段
    if (
      typeof dept.bedCount !== 'number' ||
      typeof dept.staffCount !== 'number' ||
      typeof dept.annualOutpatientVisits !== 'number' ||
      typeof dept.annualDischargedPatients !== 'number'
    ) {
      return false;
    }

    // 检查百分比字段范围
    if (
      dept.bedUtilizationRate < 0 ||
      dept.bedUtilizationRate > 100
    ) {
      return false;
    }

    // 检查科室类型
    const validDeptTypes = ['临床', '医技', '护理', '行政', '后勤'];
    if (!validDeptTypes.includes(dept.deptType)) {
      return false;
    }
  }

  return true;
}

/**
 * 校验质控记录数据
 */
export function validateQCRecords(data: QCRecord[]): boolean {
  if (!Array.isArray(data) || data.length === 0) {
    return false;
  }

  for (const record of data) {
    // 检查必需字段
    if (
      !record.recordId ||
      !record.deptCode ||
      !record.inspectionDate ||
      !record.clauseId
    ) {
      return false;
    }

    // 检查数值字段
    if (
      typeof record.score !== 'number' ||
      typeof record.fullScore !== 'number' ||
      typeof record.deduction !== 'number'
    ) {
      return false;
    }

    // 检查分数合理性
    if (record.score > record.fullScore) {
      return false;
    }

    // 检查检查类型
    const validInspectionTypes = [
      '月度',
      '季度',
      '年度',
      '飞行检查',
      '专项检查',
    ];
    if (!validInspectionTypes.includes(record.inspectionType)) {
      return false;
    }

    // 检查整改状态
    const validStatuses = ['已整改', '整改中', '未整改'];
    if (!validStatuses.includes(record.remediationStatus)) {
      return false;
    }
  }

  return true;
}

// ==================== 工具函数 ====================

/**
 * 解析 CSV 单行（处理引号）
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // 转义引号
        current += '"';
        i++;
      } else {
        // 开始或结束引号区域
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

/**
 * 安全解析整数
 */
function parseIntOrDefault(value: string, defaultValue: number): number {
  const parsed = parseInt(value, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * 安全解析浮点数
 */
function parseFloatOrDefault(
  value: string,
  defaultValue: number
): number {
  const parsed = parseFloat(value);
  return isNaN(parsed) ? defaultValue : parsed;
}

// ==================== 导出 ====================

export { parseCSVLine, parseIntOrDefault, parseFloatOrDefault };