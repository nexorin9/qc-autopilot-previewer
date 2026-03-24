/**
 * 质控自动驾驶预检器 - 自动驾驶评审引擎核心
 * Autopilot Audit Engine for QC Autopilot Previewer
 *
 * LLM扮演飞行检查官，逐条款检查科室数据，输出通过概率和风险评估
 */

import { LLMClient } from './llmClient.js';
import type {
  Clause,
  DeptData,
  DeptProfile,
  AuditResult,
  RiskLevel,
  WeakClause,
} from './types.js';

// 风险阈值
const RISK_THRESHOLDS = {
  HIGH: 70,
  MEDIUM: 40,
};

/**
 * 自动驾驶评审引擎
 * 模拟飞行检查官，对科室进行逐条款审查
 */
export class AutopilotEngine {
  private llmClient: LLMClient;
  private cache: Map<string, AuditResult> = new Map();

  constructor(llmClient?: LLMClient) {
    this.llmClient = llmClient || new LLMClient();
  }

  /**
   * 设置 Mock 模式
   */
  setMockMode(enabled: boolean): void {
    this.llmClient.setMockMode(enabled);
  }

  /**
   * 审查单个条款
   */
  async auditClause(
    clause: Clause,
    dept: DeptData,
    profile: DeptProfile
  ): Promise<AuditResult> {
    // 检查缓存
    const cacheKey = `${dept.deptCode}-${clause.id}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return cached;
    }

    // 生成检查官提示词
    const systemPrompt = this.generateAuditorSystemPrompt();
    const userPrompt = this.generateAuditorPrompt(clause, dept, profile);

    // 调用 LLM
    const response = await this.llmClient.generateWithRole(systemPrompt, userPrompt);

    // 解析响应
    const result = this.parseAuditorResponse(response, clause, dept);

    // 缓存结果
    this.cache.set(cacheKey, result);

    return result;
  }

  /**
   * 生成飞行检查官系统提示词
   */
  private generateAuditorSystemPrompt(): string {
    return `你是一位资深的医疗质量控制评审专家，具有丰富的飞行检查经验。你的任务是模拟飞行检查官的角色，对医院科室进行条款审查。

角色设定：
- 你是一位严谨、公正的飞行检查官
- 你熟悉国家医疗质量控制标准和评审条款
- 你能够基于数据发现潜在的风险点
- 你的评估应该客观、有据可查

输出要求：
- 以JSON格式输出审查结果
- passProbability: 0-100的浮点数，表示通过概率
- riskLevel: "high", "medium", 或 "low"
- estimatedScore: 预估得分（满分100）
- keyRiskPoints: 关键风险点数组（最多5个）
- riskReasoning: 风险原因分析（100-200字）
- recommendedFocus: 建议重点关注（50-100字）
- historicalSimilarIssues: 历史类似问题（可选，50字以内）

请严格按JSON格式输出，不要包含其他内容。`;
  }

  /**
   * 生成检查官用户提示词
   */
  private generateAuditorPrompt(
    clause: Clause,
    dept: DeptData,
    profile: DeptProfile
  ): string {
    // 科室画像摘要
    const profileSummary = this.buildProfileSummary(dept, profile);

    // 薄弱条款信息
    const weakClauseInfo = this.buildWeakClauseInfo(profile.weakClauses);

    // 风险模式信息
    const riskPatternInfo = profile.riskPatterns.length > 0
      ? `风险模式：${profile.riskPatterns.join('、')}`
      : '暂无明显风险模式';

    return `## 审查条款

**条款编号**: ${clause.code}
**条款名称**: ${clause.name}
**条款内容**: ${clause.content}
**检查方式**: ${clause.inspectionMethod}
**权重**: ${clause.weight}
**常见扣分点**: ${clause.commonDeductionPoints.join('；') || '无明确记录'}
${clause.legalBasis ? `**法规依据**: ${clause.legalBasis}` : ''}

## 科室信息

${profileSummary}

## 科室画像

- **风险等级**: ${this.getRiskLevelText(profile.riskLevel)}
- **综合风险评分**: ${profile.overallRiskScore}
- **历史表现趋势**: ${profile.performanceTrend}
- **整改完成率**: ${profile.remediationCompletionRate.toFixed(1)}%

## 薄弱条款

${weakClauseInfo}

## 风险模式

${riskPatternInfo}

## 审查任务

作为飞行检查官，请对上述科室在"${clause.name}"这一条款上的表现进行审查。

请根据：
1. 科室的历史质控数据表现
2. 科室的薄弱条款情况
3. 科室的风险模式
4. 条款的具体要求

给出该科室在该条款上的：
- 通过概率评估
- 风险等级判定
- 关键风险点识别
- 风险原因分析
- 重点关注建议

请以JSON格式输出审查结果。`;
  }

  /**
   * 构建科室画像摘要
   */
  private buildProfileSummary(dept: DeptData, profile: DeptProfile): string {
    return `
**科室名称**: ${dept.deptName}
**科室类型**: ${dept.deptType}
**床位数**: ${dept.bedCount}
**职工人数**: ${dept.staffCount}
**年度门诊量**: ${dept.annualOutpatientVisits}
**年度出院人次**: ${dept.annualDischargedPatients}
**平均住院日**: ${dept.averageLengthOfStay}天
**病床使用率**: ${(dept.bedUtilizationRate * 100).toFixed(1)}%
**成立年份**: ${dept.establishedYear}
${dept.remark ? `**备注**: ${dept.remark}` : ''}
**最近检查次数**: ${profile.recentInspectionCount}次`;
  }

  /**
   * 构建薄弱条款信息
   */
  private buildWeakClauseInfo(weakClauses: WeakClause[]): string {
    if (weakClauses.length === 0) {
      return '暂无明显薄弱条款';
    }

    return weakClauses
      .slice(0, 5)
      .map((wc, i) => `${i + 1}. ${wc.clauseName} (风险评分: ${wc.riskScore}, 平均扣分: ${wc.averageDeduction.toFixed(1)})`)
      .join('\n');
  }

  /**
   * 解析飞行检查官响应
   */
  parseAuditorResponse(
    response: string,
    clause: Clause,
    dept: DeptData
  ): AuditResult {
    try {
      // 尝试提取JSON
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        // 如果没有找到JSON，返回默认结果
        return this.createDefaultResult(clause, dept);
      }

      const parsed = JSON.parse(jsonMatch[0]);

      // 验证和标准化数据
      const passProbability = this.clampValue(
        typeof parsed.passProbability === 'number' ? parsed.passProbability : 50,
        0,
        100
      );

      const riskLevel = this.normalizeRiskLevel(parsed.riskLevel);
      const estimatedScore = this.clampValue(
        typeof parsed.estimatedScore === 'number' ? parsed.estimatedScore : 100 - (100 - passProbability),
        0,
        100
      );

      const keyRiskPoints = Array.isArray(parsed.keyRiskPoints)
        ? parsed.keyRiskPoints.slice(0, 5)
        : [];

      const riskReasoning = typeof parsed.riskReasoning === 'string'
        ? parsed.riskReasoning
        : '基于历史数据分析得出';

      const recommendedFocus = typeof parsed.recommendedFocus === 'string'
        ? parsed.recommendedFocus
        : '建议关注条款要求，确保符合标准';

      const estimatedFullScore = clause.weight;
      const estimatedDeduction = Math.round((estimatedScore / 100) * clause.weight);

      return {
        clauseId: clause.id,
        clauseCode: clause.code,
        deptCode: dept.deptCode,
        passProbability,
        riskLevel,
        estimatedScore,
        estimatedFullScore,
        estimatedDeduction,
        keyRiskPoints,
        riskReasoning,
        recommendedFocus,
        historicalSimilarIssues: parsed.historicalSimilarIssues || undefined,
      };
    } catch (error) {
      // JSON解析失败，返回默认结果
      console.warn(`解析LLM响应失败，使用默认结果: ${error instanceof Error ? error.message : '未知错误'}`);
      return this.createDefaultResult(clause, dept);
    }
  }

  /**
   * 创建默认审查结果
   */
  private createDefaultResult(clause: Clause, dept: DeptData): AuditResult {
    return {
      clauseId: clause.id,
      clauseCode: clause.code,
      deptCode: dept.deptCode,
      passProbability: 50,
      riskLevel: 'medium',
      estimatedScore: 50,
      estimatedFullScore: clause.weight,
      estimatedDeduction: clause.weight / 2,
      keyRiskPoints: ['数据不足，无法准确评估'],
      riskReasoning: '由于数据不足，无法进行准确评估，建议人工复核。',
      recommendedFocus: '建议补充历史数据后重新评估。',
    };
  }

  /**
   * 批量审查条款
   */
  async batchAudit(
    clauses: Clause[],
    dept: DeptData,
    profile: DeptProfile,
    maxConcurrent: number = 3
  ): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const queue = [...clauses];
    const running: Promise<void>[] = [];

    while (queue.length > 0 || running.length > 0) {
      // 启动新的审查直到达到并发限制
      while (running.length < maxConcurrent && queue.length > 0) {
        const clause = queue.shift()!;
        const promise = this.auditClause(clause, dept, profile)
          .then(result => {
            results.push(result);
          })
          .finally(() => {
            const index = running.indexOf(promise);
            if (index > -1) {
              running.splice(index, 1);
            }
          });
        running.push(promise);
      }

      // 等待任意一个审查完成
      if (running.length > 0) {
        await Promise.race(running);
      }
    }

    return results;
  }

  /**
   * 计算总体风险
   */
  calculateOverallRisk(results: AuditResult[]): { riskLevel: string; score: number } {
    if (results.length === 0) {
      return { riskLevel: 'low', score: 0 };
    }

    // 计算加权平均通过概率
    let totalWeight = 0;
    let weightedPassProb = 0;

    for (const result of results) {
      // 使用通过概率作为权重（通过概率越低，风险越高）
      const weight = 100 - result.passProbability;
      weightedPassProb += weight * result.passProbability;
      totalWeight += weight;
    }

    const avgPassProb = totalWeight > 0 ? weightedPassProb / totalWeight : 50;
    const riskScore = 100 - avgPassProb;

    // 确定风险等级
    let riskLevel: string;
    if (riskScore >= RISK_THRESHOLDS.HIGH) {
      riskLevel = '高风险';
    } else if (riskScore >= RISK_THRESHOLDS.MEDIUM) {
      riskLevel = '中风险';
    } else {
      riskLevel = '低风险';
    }

    return {
      riskLevel,
      score: Math.round(riskScore),
    };
  }

  /**
   * 清空缓存
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * 获取缓存大小
   */
  getCacheSize(): number {
    return this.cache.size;
  }

  /**
   * 获取 API 调用统计
   */
  getAPICallStats() {
    return this.llmClient.getStats();
  }

  /**
   * 打印 API 调用统计
   */
  printAPICallStats(): void {
    this.llmClient.printStatsSummary();
  }

  /**
   * 重置 API 调用统计
   */
  resetAPICallStats(): void {
    this.llmClient.resetStats();
  }

  // ==================== 私有辅助方法 ====================

  /**
   * 将值限制在指定范围内
   */
  private clampValue(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
  }

  /**
   * 标准化风险等级
   */
  private normalizeRiskLevel(level: string | undefined): RiskLevel {
    if (!level) return 'medium';

    const normalized = level.toLowerCase().trim();
    if (normalized === 'high' || normalized === '高风险') {
      return 'high';
    } else if (normalized === 'low' || normalized === '低风险') {
      return 'low';
    }
    return 'medium';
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
}

// 导出单例
export const autopilotEngine = new AutopilotEngine();

// 导出便捷函数
export async function auditClause(
  clause: Clause,
  dept: DeptData,
  profile: DeptProfile
): Promise<AuditResult> {
  return autopilotEngine.auditClause(clause, dept, profile);
}

export async function batchAudit(
  clauses: Clause[],
  dept: DeptData,
  profile: DeptProfile,
  maxConcurrent?: number
): Promise<AuditResult[]> {
  return autopilotEngine.batchAudit(clauses, dept, profile, maxConcurrent);
}

export function calculateOverallRisk(
  results: AuditResult[]
): { riskLevel: string; score: number } {
  return autopilotEngine.calculateOverallRisk(results);
}
