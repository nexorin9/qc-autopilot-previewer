/**
 * 质控自动驾驶预检器 - 整改建议生成器
 * Remediation Generator for QC Autopilot Previewer
 *
 * 对高风险条款，生成具体可执行的整改建议
 */

import { LLMClient } from './llmClient.js';
import type {
  AuditResult,
  Clause,
  DeptProfile,
  Remediation,
  Priority,
} from './types.js';

// 优先级阈值
const PRIORITY_THRESHOLDS = {
  P0: 80, // riskScore >= 80 -> P0
  P1: 50, // riskScore >= 50 -> P1
};

// 默认整改周期（天）
const DEFAULT_REMEDIATION_DAYS: Record<Priority, number> = {
  P0: 7,
  P1: 30,
  P2: 90,
};

// 整改周期上限（天）
const MAX_REMEDIATION_DAYS: Record<Priority, number> = {
  P0: 14,
  P1: 60,
  P2: 180,
};

/**
 * 整改建议生成器
 * 基于审查结果和条款信息，生成具体可执行的整改建议
 */
export class RemediationGenerator {
  private llmClient: LLMClient;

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
   * 生成单个整改建议
   */
  async generateRemediation(
    auditResult: AuditResult,
    clause: Clause,
    dept: DeptProfile
  ): Promise<Remediation> {
    // 生成建议ID
    const id = this.generateRemediationId(auditResult, dept);

    // 计算优先级
    const priority = this.calculatePriority(auditResult);

    // 生成问题描述
    const problemDescription = this.generateProblemDescription(auditResult, clause, dept);

    // 生成整改建议（使用LLM）
    const remediationSuggestion = await this.generateSuggestionWithLLM(
      auditResult,
      clause,
      dept,
      problemDescription
    );

    // 计算预计整改周期
    const estimatedDays = this.calculateEstimatedDays(auditResult, priority);

    // 生成所需资源
    const requiredResources = this.generateRequiredResources(clause, auditResult);

    // 生成责任部门
    const responsiblePerson = this.generateResponsiblePerson(clause, dept);

    // 生成整改目标
    const remediationGoal = this.generateRemediationGoal(auditResult, clause);

    return {
      id,
      clauseId: clause.id,
      deptCode: dept.deptCode,
      problemDescription,
      remediationSuggestion,
      priority,
      estimatedDays,
      requiredResources,
      responsiblePerson,
      remediationGoal,
    };
  }

  /**
   * 批量生成整改建议
   */
  async generateBulkRemediations(
    results: AuditResult[],
    clauses: Clause[],
    profiles: DeptProfile[]
  ): Promise<Remediation[]> {
    const remediations: Remediation[] = [];

    // 按科室分组处理
    const deptProfilesMap = new Map(profiles.map(p => [p.deptCode, p]));

    for (const result of results) {
      // 只对高风险和中风险生成整改建议
      if (result.riskLevel === 'low') {
        continue;
      }

      const clause = clauses.find(c => c.id === result.clauseId);
      const profile = deptProfilesMap.get(result.deptCode);

      if (!clause || !profile) {
        continue;
      }

      try {
        const remediation = await this.generateRemediation(result, clause, profile);
        remediations.push(remediation);
      } catch (error) {
        console.warn(
          `生成整改建议失败: 条款=${result.clauseId}, 科室=${result.deptCode}, ` +
          `错误=${error instanceof Error ? error.message : '未知错误'}`
        );
      }
    }

    return remediations;
  }

  /**
   * 按优先级排序整改建议
   */
  prioritizeRemediations(remediations: Remediation[]): Remediation[] {
    const priorityOrder: Record<Priority, number> = {
      P0: 0,
      P1: 1,
      P2: 2,
    };

    return [...remediations].sort((a, b) => {
      // 首先按优先级排序
      const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
      if (priorityDiff !== 0) {
        return priorityDiff;
      }

      // 同优先级按预计整改周期升序
      return a.estimatedDays - b.estimatedDays;
    });
  }

  /**
   * 格式化整改建议为文本
   */
  formatRemediationAsText(r: Remediation): string {
    const lines: string[] = [];

    lines.push(`## ${r.clauseId} - ${r.deptCode}`);
    lines.push('');
    lines.push(`**优先级**: ${r.priority}`);
    lines.push(`**预计整改周期**: ${r.estimatedDays}天`);
    lines.push('');

    lines.push('### 问题描述');
    lines.push(r.problemDescription);
    lines.push('');

    lines.push('### 整改建议');
    lines.push(r.remediationSuggestion);
    lines.push('');

    lines.push('### 整改目标');
    lines.push(r.remediationGoal);

    if (r.requiredResources) {
      lines.push('');
      lines.push('### 所需资源');
      lines.push(r.requiredResources);
    }

    if (r.responsiblePerson) {
      lines.push('');
      lines.push(`**责任部门/人员**: ${r.responsiblePerson}`);
    }

    return lines.join('\n');
  }

  // ==================== 私有辅助方法 ====================

  /**
   * 生成整改建议ID
   */
  private generateRemediationId(auditResult: AuditResult, dept: DeptProfile): string {
    const timestamp = Date.now().toString(36);
    const shortCode = `${dept.deptCode}-${auditResult.clauseId}`.slice(0, 10);
    return `REM-${shortCode}-${timestamp}`;
  }

  /**
   * 计算优先级
   */
  private calculatePriority(auditResult: AuditResult): Priority {
    const riskScore = 100 - auditResult.passProbability;

    if (riskScore >= PRIORITY_THRESHOLDS.P0) {
      return 'P0';
    } else if (riskScore >= PRIORITY_THRESHOLDS.P1) {
      return 'P1';
    }
    return 'P2';
  }

  /**
   * 生成问题描述
   */
  private generateProblemDescription(
    auditResult: AuditResult,
    clause: Clause,
    dept: DeptProfile
  ): string {
    const parts: string[] = [];

    // 条款信息
    parts.push(`条款"${clause.name}"（${clause.code}）`);

    // 风险等级
    const riskText = this.getRiskLevelText(auditResult.riskLevel);
    parts.push(`存在${riskText}，`);

    // 通过概率
    parts.push(`历史通过概率约${auditResult.passProbability.toFixed(0)}%。`);

    // 关键风险点
    if (auditResult.keyRiskPoints.length > 0) {
      const topRiskPoints = auditResult.keyRiskPoints.slice(0, 3);
      parts.push(`主要风险点包括：${topRiskPoints.join('；')}。`);
    }

    // 风险原因
    if (auditResult.riskReasoning) {
      parts.push(`原因分析：${auditResult.riskReasoning.slice(0, 100)}。`);
    }

    return parts.join('');
  }

  /**
   * 使用LLM生成具体整改建议
   */
  private async generateSuggestionWithLLM(
    auditResult: AuditResult,
    clause: Clause,
    dept: DeptProfile,
    problemDescription: string
  ): Promise<string> {
    // 构建提示词
    const systemPrompt = `你是一位资深的医疗质量控制整改专家。你的任务是针对具体的质控问题，生成具体、可执行、有明确动作的整改建议。

输出要求：
- 整改建议必须具体明确，不能是泛泛而谈
- 必须包含具体的动作步骤（如：修订XX制度/流程、组织XX培训、设置XX提醒、建立XX机制）
- 必须针对该条款的具体风险点，不能套用到其他条款
- 建议应该符合医院实际情况，具有可操作性
- 语言简洁专业，符合中式医院管理表达习惯

请直接输出整改建议，不要输出其他内容，控制在200字以内。`;

    const userPrompt = `## 科室信息
- 科室名称: ${dept.deptName}
- 整改完成率: ${dept.remediationCompletionRate.toFixed(1)}%
- 风险模式: ${dept.riskPatterns.length > 0 ? dept.riskPatterns.join('、') : '暂无明显风险模式'}

## 评审条款
- 条款名称: ${clause.name}
- 条款编号: ${clause.code}
- 条款内容: ${clause.content}
- 检查方式: ${clause.inspectionMethod}
- 常见扣分点: ${clause.commonDeductionPoints.join('；') || '无明确记录'}

## 审查结果
- 通过概率: ${auditResult.passProbability.toFixed(0)}%
- 风险等级: ${this.getRiskLevelText(auditResult.riskLevel)}
- 关键风险点: ${auditResult.keyRiskPoints.join('；')}
- 风险原因: ${auditResult.riskReasoning}
- 建议重点关注: ${auditResult.recommendedFocus}

## 问题描述
${problemDescription}

## 整改建议
请针对上述问题，生成具体可执行的整改建议（200字以内）：`;

    try {
      const response = await this.llmClient.generateWithRole(systemPrompt, userPrompt);
      return response.trim();
    } catch (error) {
      // 如果LLM调用失败，生成基于规则的建议
      console.warn(`LLM调用失败，使用基于规则的默认建议: ${error instanceof Error ? error.message : '未知错误'}`);
      return this.generateRuleBasedSuggestion(auditResult, clause);
    }
  }

  /**
   * 生成基于规则的整改建议（当LLM不可用时）
   */
  private generateRuleBasedSuggestion(auditResult: AuditResult, clause: Clause): string {
    const suggestions: string[] = [];

    // 基于条款类别生成建议
    switch (clause.category) {
      case '制度管理':
        suggestions.push('梳理完善本科室相关制度文件');
        suggestions.push('明确责任分工和执行流程');
        suggestions.push('建立制度培训机制');
        break;
      case '流程规范':
        suggestions.push('绘制/更新业务流程图');
        suggestions.push('明确各环节责任人和时间节点');
        suggestions.push('建立流程执行检查机制');
        break;
      case '质量控制':
        suggestions.push('建立质量指标监测机制');
        suggestions.push('定期开展自评和问题分析');
        suggestions.push('落实持续改进措施');
        break;
      case '安全防护':
        suggestions.push('完善安全防护设施');
        suggestions.push('开展安全教育和培训');
        suggestions.push('建立安全隐患排查机制');
        break;
      case '文件管理':
        suggestions.push('规范文件档案管理');
        suggestions.push('建立文件更新和废止机制');
        suggestions.push('完善记录表单和台账');
        break;
      case '人员培训':
        suggestions.push('制定年度培训计划');
        suggestions.push('组织专项技能培训');
        suggestions.push('建立培训效果评估机制');
        break;
      case '设备管理':
        suggestions.push('建立设备维护保养制度');
        suggestions.push('完善设备使用操作规程');
        suggestions.push('定期开展设备检查');
        break;
      case '信息管理':
        suggestions.push('完善信息系统权限管理');
        suggestions.push('规范数据录入和审核流程');
        suggestions.push('建立数据备份和恢复机制');
        break;
      default:
        suggestions.push('对照标准要求自查整改');
        suggestions.push('完善相关记录和台账');
        suggestions.push('定期开展自评改进');
    }

    // 结合风险点生成针对性建议
    if (auditResult.keyRiskPoints.length > 0) {
      suggestions.unshift(`重点关注：${auditResult.keyRiskPoints[0]}`);
    }

    return suggestions.slice(0, 4).join('；') + '。';
  }

  /**
   * 计算预计整改周期
   */
  private calculateEstimatedDays(auditResult: AuditResult, priority: Priority): number {
    // 基础周期
    let days = DEFAULT_REMEDIATION_DAYS[priority];

    // 根据风险等级调整
    if (auditResult.riskLevel === 'high') {
      days = Math.min(days * 0.5, MAX_REMEDIATION_DAYS[priority]);
    } else if (auditResult.riskLevel === 'medium') {
      days = Math.min(days * 0.75, MAX_REMEDIATION_DAYS[priority]);
    }

    return Math.max(1, Math.round(days));
  }

  /**
   * 生成所需资源
   */
  private generateRequiredResources(clause: Clause, auditResult: AuditResult): string | undefined {
    const resources: string[] = [];

    // 基于检查方式估算资源
    switch (clause.inspectionMethod) {
      case '现场检查':
        resources.push('检查所需工具/仪器');
        break;
      case '查阅资料':
        resources.push('档案室/资料室权限');
        resources.push('历史记录文档');
        break;
      case '访谈':
        resources.push('相关人员时间安排');
        break;
      case '数据提取':
        resources.push('信息系统查询权限');
        resources.push('数据统计工具');
        break;
    }

    // 基于条款类别补充资源
    if (clause.category === '人员培训') {
      resources.push('培训场地');
      resources.push('培训师资');
    }

    return resources.length > 0 ? resources.join('、') : undefined;
  }

  /**
   * 生成责任部门/人员
   */
  private generateResponsiblePerson(clause: Clause, dept: DeptProfile): string | undefined {
    // 基于条款类别推断责任部门
    if (clause.category === '质量控制' || clause.category === '安全防护') {
      return `${dept.deptName}科主任 / 护士长`;
    }
    return `${dept.deptName}科主任`;
  }

  /**
   * 生成整改目标
   */
  private generateRemediationGoal(
    auditResult: AuditResult,
    clause: Clause
  ): string {
    const targetScore = Math.min(100, auditResult.estimatedScore + 20);
    const targetPassProb = Math.min(90, auditResult.passProbability + 30);

    return `通过整改，条款得分率提升至${targetScore}分以上，` +
      `通过概率提升至${targetPassProb}%以上，消除关键风险点。`;
  }

  /**
   * 获取风险等级文本
   */
  private getRiskLevelText(riskLevel: string): string {
    const map: Record<string, string> = {
      high: '高风险',
      medium: '中风险',
      low: '低风险',
    };
    return map[riskLevel] || '未知风险';
  }
}

// 导出单例
export const remediationGenerator = new RemediationGenerator();

// 导出便捷函数
export async function generateRemediation(
  auditResult: AuditResult,
  clause: Clause,
  dept: DeptProfile
): Promise<Remediation> {
  return remediationGenerator.generateRemediation(auditResult, clause, dept);
}

export async function generateBulkRemediations(
  results: AuditResult[],
  clauses: Clause[],
  profiles: DeptProfile[]
): Promise<Remediation[]> {
  return remediationGenerator.generateBulkRemediations(results, clauses, profiles);
}

export function prioritizeRemediations(remediations: Remediation[]): Remediation[] {
  return remediationGenerator.prioritizeRemediations(remediations);
}

export function formatRemediationAsText(r: Remediation): string {
  return remediationGenerator.formatRemediationAsText(r);
}