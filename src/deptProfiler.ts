/**
 * 质控自动驾驶预检器 - 科室画像构建器
 * Department Profiler Module for QC Autopilot Previewer
 */

import type {
  DeptData,
  QCRecord,
  DeptProfile,
  WeakClause,
  RiskLevel,
  RISK_THRESHOLDS,
} from './types.js';

// 风险阈值常量
const RISK_THRESHOLDS_VALUES = {
  HIGH: 70,
  MEDIUM: 40,
};

/**
 * 科室画像构建器
 * 基于历史质控数据构建科室画像，识别薄弱条款和风险模式
 */
export class DeptProfiler {
  /**
   * 构建科室画像
   */
  buildProfile(dept: DeptData, qcRecords: QCRecord[]): DeptProfile {
    // 筛选本科室的质控记录
    const deptRecords = qcRecords.filter(r => r.deptCode === dept.deptCode);

    // 计算综合风险评分
    const overallRiskScore = this.calculateOverallRiskScore(deptRecords);

    // 确定风险等级
    const riskLevel = this.determineRiskLevel(overallRiskScore);

    // 识别薄弱条款
    const weakClauses = this.identifyWeakClauses(deptRecords);

    // 检测风险模式
    const riskPatterns = this.detectPatterns(deptRecords, weakClauses);

    // 分析历史表现趋势
    const performanceTrend = this.analyzePerformanceTrend(deptRecords);

    // 计算整改完成率
    const remediationCompletionRate = this.calculateRemediationCompletionRate(deptRecords);

    // 生成画像摘要
    const summary = this.generateDeptSummary({
      deptCode: dept.deptCode,
      deptName: dept.deptName,
      overallRiskScore,
      riskLevel,
      weakClauses,
      riskPatterns,
      performanceTrend,
      summary: '',
      recentInspectionCount: deptRecords.length,
      remediationCompletionRate,
    });

    return {
      deptCode: dept.deptCode,
      deptName: dept.deptName,
      overallRiskScore,
      riskLevel,
      weakClauses,
      riskPatterns,
      performanceTrend,
      summary,
      recentInspectionCount: deptRecords.length,
      remediationCompletionRate,
    };
  }

  /**
   * 识别薄弱条款
   */
  identifyWeakClauses(records: QCRecord[]): WeakClause[] {
    // 按条款ID分组
    const clauseMap = new Map<string, QCRecord[]>();

    for (const record of records) {
      const existing = clauseMap.get(record.clauseId) || [];
      existing.push(record);
      clauseMap.set(record.clauseId, existing);
    }

    const weakClauses: WeakClause[] = [];

    for (const [clauseId, clauseRecords] of clauseMap) {
      if (clauseRecords.length === 0) continue;

      // 计算该条款的平均扣分
      const totalDeduction = clauseRecords.reduce((sum, r) => sum + r.deduction, 0);
      const averageDeduction = totalDeduction / clauseRecords.length;

      // 计算风险评分（基于扣分率和扣分频率）
      const riskScore = this.calculateRiskScore(clauseId, clauseRecords);

      // 提取最近扣分情况
      const recentDeductions = clauseRecords
        .sort((a, b) => new Date(b.inspectionDate).getTime() - new Date(a.inspectionDate).getTime())
        .slice(0, 5)
        .map(r => r.deduction);

      // 判断趋势
      const trend = this.determineClauseTrend(clauseRecords);

      // 找出首要原因
      const primaryReason = this.extractPrimaryReason(clauseRecords);

      // 风险评分高于阈值才认为是薄弱条款
      if (riskScore >= RISK_THRESHOLDS_VALUES.MEDIUM) {
        weakClauses.push({
          clauseId,
          clauseName: clauseRecords[0].clauseName,
          riskScore,
          frequency: clauseRecords.length,
          averageDeduction,
          recentDeductions,
          trend,
          primaryReason,
        });
      }
    }

    // 按风险评分降序排列
    return weakClauses.sort((a, b) => b.riskScore - a.riskScore);
  }

  /**
   * 计算条款风险评分
   * 基于扣分率、扣分频率、扣分趋势计算
   */
  calculateRiskScore(clauseId: string, records: QCRecord[]): number {
    if (records.length === 0) return 0;

    // 计算平均扣分率
    const deductionRates = records.map(r => r.deduction / r.fullScore);
    const avgDeductionRate = deductionRates.reduce((a, b) => a + b, 0) / deductionRates.length;

    // 频率因子（检查次数越多，权重越高）
    const frequencyFactor = Math.min(records.length / 5, 1) * 30;

    // 最近表现因子（最近3次扣分率的权重更高）
    const recentRecords = records
      .sort((a, b) => new Date(b.inspectionDate).getTime() - new Date(a.inspectionDate).getTime())
      .slice(0, 3);
    const recentDeductionRate = recentRecords.reduce((sum, r) => sum + r.deduction / r.fullScore, 0) / recentRecords.length;

    // 趋势因子（如果最近扣分率比历史高，说明在恶化）
    const historicalAvg = avgDeductionRate;
    const trendFactor = recentDeductionRate > historicalAvg ? 15 : (recentDeductionRate < historicalAvg ? -10 : 0);

    // 综合风险评分（扣分率越高风险越高，乘以100转为百分制）
    const baseScore = avgDeductionRate * 100;
    const riskScore = baseScore + frequencyFactor + trendFactor;

    return Math.min(100, Math.max(0, Math.round(riskScore)));
  }

  /**
   * 检测风险模式
   */
  detectPatterns(records: QCRecord[], weakClauses: WeakClause[]): string[] {
    const patterns: string[] = [];

    if (records.length === 0) return patterns;

    // 检测连续下滑模式
    const isConsecutiveDecline = this.detectConsecutiveDecline(records);
    if (isConsecutiveDecline) {
      patterns.push('连续下滑');
    }

    // 检测偶发异常模式
    const hasOccasionalAnomaly = this.detectOccasionalAnomaly(records);
    if (hasOccasionalAnomaly) {
      patterns.push('偶发异常');
    }

    // 检测突发恶化模式
    const hasSuddenWorsening = this.detectSuddenWorsening(records);
    if (hasSuddenWorsening) {
      patterns.push('突发恶化');
    }

    // 检测持续低迷模式
    const isPersistentLow = this.detectPersistentLow(records);
    if (isPersistentLow) {
      patterns.push('持续低迷');
    }

    // 检测波动较大模式
    const hasHighVolatility = this.detectHighVolatility(records);
    if (hasHighVolatility) {
      patterns.push('波动较大');
    }

    // 基于薄弱条款检测模式
    if (weakClauses.length >= 3) {
      patterns.push('多条款薄弱');
    }

    // 检测未整改问题累积
    const unremediatedCount = records.filter(r => r.remediationStatus === '未整改').length;
    if (unremediatedCount >= 2) {
      patterns.push('未整改问题累积');
    }

    // 检测飞行检查发现问题
    const unannouncedFindings = records.filter(r => r.inspectionType === '飞行检查' && r.deduction > 20);
    if (unannouncedFindings.length >= 1) {
      patterns.push('飞行检查暴露问题');
    }

    return [...new Set(patterns)]; // 去重
  }

  /**
   * 生成科室画像摘要
   */
  generateDeptSummary(profile: DeptProfile): string {
    const { deptName, riskLevel, weakClauses, riskPatterns, performanceTrend, remediationCompletionRate } = profile;

    const riskLevelText = this.getRiskLevelText(riskLevel);
    const trendText = this.getTrendText(performanceTrend);

    let summary = `${deptName}科室综合风险等级为"${riskLevelText}"。`;

    // 添加薄弱条款信息
    if (weakClauses.length > 0) {
      const topWeakClauses = weakClauses.slice(0, 3);
      const clauseNames = topWeakClauses.map(c => c.clauseName).join('、');
      summary += `薄弱条款包括：${clauseNames}。`;
    }

    // 添加风险模式信息
    if (riskPatterns.length > 0) {
      const patternText = riskPatterns.slice(0, 2).join('、');
      summary += `主要风险模式：${patternText}。`;
    }

    // 添加趋势信息
    summary += `整体${trendText}。`;

    // 添加整改情况
    summary += `整改完成率为${remediationCompletionRate.toFixed(1)}%。`;

    return summary;
  }

  // ==================== 私有辅助方法 ====================

  /**
   * 计算综合风险评分
   */
  private calculateOverallRiskScore(records: QCRecord[]): number {
    if (records.length === 0) return 0;

    // 计算整体扣分率
    const totalDeduction = records.reduce((sum, r) => sum + r.deduction, 0);
    const totalFullScore = records.reduce((sum, r) => sum + r.fullScore, 0);
    const overallDeductionRate = totalDeduction / totalFullScore;

    // 加权风险评分（考虑频率）
    const frequencyWeight = Math.min(records.length / 10, 1) * 0.3 + 0.7;
    const riskScore = overallDeductionRate * 100 * frequencyWeight;

    return Math.min(100, Math.max(0, Math.round(riskScore)));
  }

  /**
   * 确定风险等级
   */
  private determineRiskLevel(score: number): RiskLevel {
    if (score >= RISK_THRESHOLDS_VALUES.HIGH) {
      return 'high';
    } else if (score >= RISK_THRESHOLDS_VALUES.MEDIUM) {
      return 'medium';
    }
    return 'low';
  }

  /**
   * 判断条款趋势
   */
  private determineClauseTrend(records: QCRecord[]): '恶化' | '稳定' | '改善' {
    if (records.length < 2) return '稳定';

    // 按日期排序
    const sorted = [...records].sort(
      (a, b) => new Date(a.inspectionDate).getTime() - new Date(b.inspectionDate).getTime()
    );

    // 将记录分成前后两半，比较平均扣分率
    const mid = Math.floor(sorted.length / 2);
    const firstHalf = sorted.slice(0, mid);
    const secondHalf = sorted.slice(mid);

    const firstHalfRate = firstHalf.reduce((sum, r) => sum + r.deduction / r.fullScore, 0) / firstHalf.length;
    const secondHalfRate = secondHalf.reduce((sum, r) => sum + r.deduction / r.fullScore, 0) / secondHalf.length;

    const rateDiff = secondHalfRate - firstHalfRate;

    if (rateDiff > 0.1) {
      return '恶化';
    } else if (rateDiff < -0.1) {
      return '改善';
    }
    return '稳定';
  }

  /**
   * 提取首要原因
   */
  private extractPrimaryReason(records: QCRecord[]): string {
    // 统计各扣分原因的频次
    const reasonCount = new Map<string, number>();

    for (const record of records) {
      const reason = record.deductionReason || '未知原因';
      const count = reasonCount.get(reason) || 0;
      reasonCount.set(reason, count + 1);
    }

    // 找出最频繁的原因
    let maxCount = 0;
    let primaryReason = '数据不足';

    for (const [reason, count] of reasonCount) {
      if (count > maxCount) {
        maxCount = count;
        primaryReason = reason;
      }
    }

    return primaryReason;
  }

  /**
   * 分析历史表现趋势
   */
  private analyzePerformanceTrend(records: QCRecord[]): '上升' | '稳定' | '下降' {
    if (records.length < 3) return '稳定';

    // 按日期排序
    const sorted = [...records].sort(
      (a, b) => new Date(a.inspectionDate).getTime() - new Date(b.inspectionDate).getTime()
    );

    // 计算得分趋势（用得分率而非扣分）
    const scores = sorted.map(r => r.score / r.fullScore);

    // 线性回归斜率
    const n = scores.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += scores[i];
      sumXY += i * scores[i];
      sumX2 += i * i;
    }

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);

    // 斜率阈值判断
    if (slope > 0.02) {
      return '上升';
    } else if (slope < -0.02) {
      return '下降';
    }
    return '稳定';
  }

  /**
   * 计算整改完成率
   */
  private calculateRemediationCompletionRate(records: QCRecord[]): number {
    if (records.length === 0) return 100;

    const remediated = records.filter(r => r.remediationStatus === '已整改').length;
    return (remediated / records.length) * 100;
  }

  /**
   * 检测连续下滑模式
   */
  private detectConsecutiveDecline(records: QCRecord[]): boolean {
    if (records.length < 3) return false;

    const sorted = [...records].sort(
      (a, b) => new Date(a.inspectionDate).getTime() - new Date(b.inspectionDate).getTime()
    );

    let consecutiveDecline = 0;
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].score < sorted[i - 1].score) {
        consecutiveDecline++;
        if (consecutiveDecline >= 2) return true;
      } else {
        consecutiveDecline = 0;
      }
    }
    return false;
  }

  /**
   * 检测偶发异常模式
   */
  private detectOccasionalAnomaly(records: QCRecord[]): boolean {
    if (records.length < 3) return false;

    // 计算标准差
    const scores = records.map(r => r.score / r.fullScore);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);

    // 如果标准差较大且大部分得分不错，说明是偶发异常
    const goodScoreCount = scores.filter(s => s >= 0.8).length;
    const anomalyCount = scores.filter(s => Math.abs(s - mean) > 2 * stdDev).length;

    return stdDev > 0.15 && anomalyCount >= 1 && goodScoreCount > anomalyCount;
  }

  /**
   * 检测突发恶化模式
   */
  private detectSuddenWorsening(records: QCRecord[]): boolean {
    if (records.length < 2) return false;

    const sorted = [...records].sort(
      (a, b) => new Date(b.inspectionDate).getTime() - new Date(a.inspectionDate).getTime()
    );

    // 最新的扣分是否显著高于历史平均
    const latest = sorted[0];
    const historicalRecords = sorted.slice(1);

    if (historicalRecords.length === 0) return false;

    const historicalAvgDeduction = historicalRecords.reduce((sum, r) => sum + r.deduction, 0) / historicalRecords.length;

    return latest.deduction > historicalAvgDeduction * 1.5 && latest.deduction > 20;
  }

  /**
   * 检测持续低迷模式
   */
  private detectPersistentLow(records: QCRecord[]): boolean {
    if (records.length < 3) return false;

    // 所有记录的得分率都低于0.75
    const lowScoreCount = records.filter(r => r.score / r.fullScore < 0.75).length;

    return lowScoreCount >= records.length * 0.8;
  }

  /**
   * 检测波动较大模式
   */
  private detectHighVolatility(records: QCRecord[]): boolean {
    if (records.length < 3) return false;

    const scores = records.map(r => r.score / r.fullScore);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);

    // 标准差大于0.2说明波动较大
    return stdDev > 0.2;
  }

  /**
   * 获取风险等级文本
   */
  private getRiskLevelText(riskLevel: RiskLevel): string {
    const map: Record<RiskLevel, string> = {
      high: '高风险',
      medium: '中风险',
      low: '低风险',
    };
    return map[riskLevel];
  }

  /**
   * 获取趋势文本
   */
  private getTrendText(trend: '上升' | '稳定' | '下降'): string {
    const map: Record<string, string> = {
      '上升': '表现呈上升趋势',
      '稳定': '表现稳定',
      '下降': '表现呈下降趋势',
    };
    return map[trend];
  }
}

// 导出单例
export const deptProfiler = new DeptProfiler();

// 导出便捷函数
export function buildDeptProfile(dept: DeptData, qcRecords: QCRecord[]): DeptProfile {
  return deptProfiler.buildProfile(dept, qcRecords);
}

export function identifyWeakClauses(records: QCRecord[]): WeakClause[] {
  return deptProfiler.identifyWeakClauses(records);
}

export function calculateClauseRiskScore(clauseId: string, records: QCRecord[]): number {
  return deptProfiler.calculateRiskScore(clauseId, records);
}

export function detectRiskPatterns(records: QCRecord[], weakClauses: WeakClause[]): string[] {
  return deptProfiler.detectPatterns(records, weakClauses);
}

export function generateDeptSummary(profile: DeptProfile): string {
  return deptProfiler.generateDeptSummary(profile);
}