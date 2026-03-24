/**
 * 质控自动驾驶预检器 - 类型定义
 * Type definitions for QC Autopilot Previewer
 */

// ==================== 基础枚举 ====================

/** 风险等级 */
export type RiskLevel = 'high' | 'medium' | 'low';

/** 优先级 */
export type Priority = 'P0' | 'P1' | 'P2';

/** 科室类型 */
export type DeptType = '临床' | '医技' | '护理' | '行政' | '后勤';

/** 扣分模式类型 */
export type DeductionPatternType = '连续下滑' | '偶发异常' | '突发恶化' | '持续低迷' | '波动较大';

/** 条款类别 */
export type ClauseCategory = '制度管理' | '流程规范' | '质量控制' | '安全防护' | '文件管理' | '人员培训' | '设备管理' | '信息管理';

// ==================== 数据接口 ====================

/**
 * 科室基本信息
 */
export interface DeptData {
  /** 科室代码 */
  deptCode: string;
  /** 科室名称 */
  deptName: string;
  /** 科室类型 */
  deptType: DeptType;
  /** 床位数 */
  bedCount: number;
  /** 职工人数 */
  staffCount: number;
  /** 年度门诊量 */
  annualOutpatientVisits: number;
  /** 年度出院人次 */
  annualDischargedPatients: number;
  /** 平均住院日 */
  averageLengthOfStay: number;
  /** 病床使用率 */
  bedUtilizationRate: number;
  /** 科室主任 */
  director: string;
  /** 护士长 */
  headNurse: string;
  /** 成立年份 */
  establishedYear: number;
  /** 备注 */
  remark?: string;
}

/**
 * 单条质控检查记录
 */
export interface QCRecord {
  /** 记录ID */
  recordId: string;
  /** 科室代码 */
  deptCode: string;
  /** 检查日期 */
  inspectionDate: string;
  /** 检查类型 */
  inspectionType: '月度' | '季度' | '年度' | '飞行检查' | '专项检查';
  /** 条款ID */
  clauseId: string;
  /** 条款名称 */
  clauseName: string;
  /** 得分 */
  score: number;
  /** 满分 */
  fullScore: number;
  /** 扣分 */
  deduction: number;
  /** 扣分原因 */
  deductionReason: string;
  /** 检查员 */
  inspector: string;
  /** 整改状态 */
  remediationStatus: '已整改' | '整改中' | '未整改';
  /** 整改期限 */
  remediationDeadline?: string;
}

/**
 * 评审条款
 */
export interface Clause {
  /** 条款ID */
  id: string;
  /** 条款编号 */
  code: string;
  /** 条款名称 */
  name: string;
  /** 条款内容 */
  content: string;
  /** 类别 */
  category: ClauseCategory;
  /** 权重 */
  weight: number;
  /** 常见扣分点 */
  commonDeductionPoints: string[];
  /** 检查方式 */
  inspectionMethod: '查阅资料' | '现场检查' | '访谈' | '数据提取' | '综合判断';
  /** 适用科室类型 */
  applicableDeptTypes: DeptType[];
  /** 法规依据 */
  legalBasis?: string;
  /** 备注 */
  remark?: string;
}

/**
 * 检查结果
 */
export interface AuditResult {
  /** 条款ID */
  clauseId: string;
  /** 条款编号 */
  clauseCode: string;
  /** 科室代码 */
  deptCode: string;
  /** 通过概率 */
  passProbability: number;
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 预估得分 */
  estimatedScore: number;
  /** 预估满分 */
  estimatedFullScore: number;
  /** 预估扣分 */
  estimatedDeduction: number;
  /** 关键风险点 */
  keyRiskPoints: string[];
  /** 风险原因分析 */
  riskReasoning: string;
  /** 建议重点关注 */
  recommendedFocus: string;
  /** 历史类似问题 */
  historicalSimilarIssues?: string;
}

/**
 * 整改建议
 */
export interface Remediation {
  /** 建议ID */
  id: string;
  /** 条款ID */
  clauseId: string;
  /** 科室代码 */
  deptCode: string;
  /** 问题描述 */
  problemDescription: string;
  /** 整改建议 */
  remediationSuggestion: string;
  /** 优先级 */
  priority: Priority;
  /** 预计整改周期（天） */
  estimatedDays: number;
  /** 所需资源 */
  requiredResources?: string;
  /** 责任部门 */
  responsiblePerson?: string;
  /** 整改目标 */
  remediationGoal: string;
}

/**
 * 科室画像
 */
export interface DeptProfile {
  /** 科室代码 */
  deptCode: string;
  /** 科室名称 */
  deptName: string;
  /** 综合风险评分 */
  overallRiskScore: number;
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 薄弱条款列表 */
  weakClauses: WeakClause[];
  /** 风险模式 */
  riskPatterns: string[];
  /** 历史表现趋势 */
  performanceTrend: '上升' | '稳定' | '下降';
  /** 画像摘要 */
  summary: string;
  /** 最近检查次数 */
  recentInspectionCount: number;
  /** 整改完成率 */
  remediationCompletionRate: number;
}

/**
 * 薄弱条款
 */
export interface WeakClause {
  /** 条款ID */
  clauseId: string;
  /** 条款名称 */
  clauseName: string;
  /** 风险评分 */
  riskScore: number;
  /** 出现频次 */
  frequency: number;
  /** 平均扣分 */
  averageDeduction: number;
  /** 最近扣分情况 */
  recentDeductions: number[];
  /** 趋势判断 */
  trend: '恶化' | '稳定' | '改善';
  /** 首要原因 */
  primaryReason: string;
}

/**
 * 报告数据结构
 */
export interface ReportData {
  /** 报告标题 */
  title: string;
  /** 报告生成时间 */
  generatedAt: string;
  /** 报告版本 */
  version: string;
  /** 涉及科室数量 */
  deptCount: number;
  /** 涉及条款数量 */
  clauseCount: number;
  /** 科室画像列表 */
  deptProfiles: DeptProfile[];
  /** 检查结果列表 */
  auditResults: AuditResult[];
  /** 整改建议列表 */
  remediations: Remediation[];
  /** 全院风险概述 */
  overallRiskSummary: OverallRiskSummary;
  /** 执行摘要 */
  executiveSummary: string;
}

/**
 * 全院风险概述
 */
export interface OverallRiskSummary {
  /** 全院平均风险评分 */
  averageRiskScore: number;
  /** 高风险科室数量 */
  highRiskDeptCount: number;
  /** 中风险科室数量 */
  mediumRiskDeptCount: number;
  /** 低风险科室数量 */
  lowRiskDeptCount: number;
  /** 高风险条款（多科室共性问题） */
  highRiskClauses: string[];
  /** 建议优先整改领域 */
  priorityAreas: string[];
}

/**
 * 风险热力图单元格
 */
export interface HeatmapCell {
  /** 科室代码 */
  deptCode: string;
  /** 条款ID */
  clauseId: string;
  /** 风险评分 */
  riskScore: number;
  /** 风险等级 */
  riskLevel: RiskLevel;
  /** 颜色标识 */
  colorTag: 'red' | 'yellow' | 'green';
}

/**
 * CLI 参数接口
 */
export interface CLIArgs {
  /** 科室数据文件路径 */
  deptData: string;
  /** 质控记录文件路径 */
  qcRecords: string;
  /** 评审标准文件路径 */
  standards: string;
  /** 输出目录 */
  output: string;
  /** API Key */
  apiKey?: string;
  /** 模型名称 */
  model?: string;
  /** Base URL */
  baseUrl?: string;
  /** Dry run 模式 */
  dryRun?: boolean;
  /** 详细输出 */
  verbose?: boolean;
  /** 最大并发数 */
  maxConcurrent?: string;
}

/**
 * LLM 配置接口
 */
export interface LLMConfig {
  /** API Key */
  apiKey: string;
  /** Base URL */
  baseUrl: string;
  /** 模型 */
  model: string;
  /** Temperature */
  temperature: number;
  /** 最大 Token */
  maxTokens: number;
}

/**
 * API 错误类型
 */
export interface APIError {
  /** 错误代码 */
  code: string;
  /** 错误消息 */
  message: string;
  /** 状态码 */
  statusCode?: number;
  /** 原始错误 */
  originalError?: Error;
}

/**
 * 解析结果类型
 */
export interface ParseResult<T> {
  /** 是否成功 */
  success: boolean;
  /** 数据 */
  data?: T;
  /** 错误信息 */
  error?: string;
  /** 解析行数 */
  parsedCount?: number;
}

/**
 * API 调用统计信息
 */
export interface APICallStats {
  /** 总调用次数 */
  totalCalls: number;
  /** 成功次数 */
  successCount: number;
  /** 失败次数 */
  failureCount: number;
  /** 超时次数 */
  timeoutCount: number;
  /** 总耗时（毫秒） */
  totalDurationMs: number;
  /** 平均耗时（毫秒） */
  averageDurationMs: number;
  /** 速率限制次数 */
  rateLimitCount: number;
  /** 最后调用时间 */
  lastCallTime: number;
}

/**
 * API 调用记录
 */
export interface APICallRecord {
  /** 调用时间 */
  timestamp: number;
  /** 耗时（毫秒） */
  durationMs: number;
  /** 是否成功 */
  success: boolean;
  /** 错误类型 */
  errorType?: 'rate_limit' | 'timeout' | 'server_error' | 'api_error' | 'unknown';
  /** 状态码 */
  statusCode?: number;
}

/**
 * 请求队列配置
 */
export interface RequestQueueConfig {
  /** 最大并发数 */
  maxConcurrent: number;
  /** 速率限制：每秒最多请求数 */
  requestsPerSecond: number;
  /** 请求间隔（毫秒） */
  requestIntervalMs: number;
  /** 最大重试次数 */
  maxRetries: number;
  /** 请求超时（毫秒） */
  timeoutMs: number;
  /** 初始重试延迟（毫秒） */
  initialRetryDelayMs: number;
}

/**
 * 请求队列状态
 */
export interface RequestQueueState {
  /** 正在运行的请求数 */
  running: number;
  /** 队列中的请求数 */
  queued: number;
  /** 是否暂停 */
  paused: boolean;
}

// ==================== 常量 ====================

/** 风险等级阈值 */
export const RISK_THRESHOLDS = {
  HIGH: 70,
  MEDIUM: 40,
} as const;

/** 优先级阈值 */
export const PRIORITY_THRESHOLDS = {
  P0: 80,
  P1: 50,
} as const;

/** 整改周期默认值（天） */
export const DEFAULT_REMEDIATION_DAYS: Record<Priority, number> = {
  P0: 7,
  P1: 30,
  P2: 90,
};
