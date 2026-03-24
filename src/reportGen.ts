/**
 * 质控自动驾驶预检器 - Markdown 报告生成器
 * Report Generator for QC Autopilot Previewer
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  DeptData,
  DeptProfile,
  Clause,
  AuditResult,
  Remediation,
  ReportData,
  OverallRiskSummary,
  HeatmapCell,
  RiskLevel,
  Priority,
  RISK_THRESHOLDS,
  PRIORITY_THRESHOLDS,
} from './types.js';

// ==================== 报告生成器类 ====================

/**
 * 报告生成器类
 */
export class ReportGen {
  private outputDir: string;

  constructor(outputDir: string = 'output') {
    this.outputDir = outputDir;
  }

  /**
   * 生成科室预检报告
   */
  generateDeptReport(
    dept: DeptData,
    profile: DeptProfile,
    results: AuditResult[],
    remediations: Remediation[],
    clauses: Clause[]
  ): string {
    const lines: string[] = [];

    // 报告头部
    lines.push('# 科室质控预检报告');
    lines.push('');
    lines.push(`**科室名称**: ${dept.deptName}`);
    lines.push(`**科室代码**: ${dept.deptCode}`);
    lines.push(`**生成时间**: ${new Date().toLocaleString('zh-CN')}`);
    lines.push('');

    // 科室概览
    lines.push('## 科室概览');
    lines.push('');
    lines.push(`| 指标 | 数值 |`);
    lines.push(`|------|------|`);
    lines.push(`| 科室类型 | ${dept.deptType} |`);
    lines.push(`| 床位数 | ${dept.bedCount} |`);
    lines.push(`| 职工人数 | ${dept.staffCount} |`);
    lines.push(`| 年门诊量 | ${dept.annualOutpatientVisits.toLocaleString()} |`);
    lines.push(`| 年出院人次 | ${dept.annualDischargedPatients.toLocaleString()} |`);
    lines.push(`| 平均住院日 | ${dept.averageLengthOfStay} 天 |`);
    lines.push(`| 病床使用率 | ${(dept.bedUtilizationRate * 100).toFixed(1)}% |`);
    lines.push(`| 科室主任 | ${dept.director} |`);
    lines.push(`| 护士长 | ${dept.headNurse} |`);
    lines.push('');

    // 风险评估摘要
    lines.push('## 风险评估摘要');
    lines.push('');
    const riskLevelTag = this.getRiskLevelTag(profile.riskLevel);
    lines.push(`**综合风险等级**: ${riskLevelTag} (${profile.overallRiskScore}分)`);
    lines.push('');
    lines.push(`**风险趋势**: ${profile.performanceTrend}`);
    lines.push(`**整改完成率**: ${(profile.remediationCompletionRate * 100).toFixed(1)}%`);
    lines.push(`**最近检查次数**: ${profile.recentInspectionCount} 次`);
    lines.push('');

    if (profile.riskPatterns.length > 0) {
      lines.push(`**风险模式**: ${profile.riskPatterns.join('、')}`);
      lines.push('');
    }

    // 薄弱条款
    if (profile.weakClauses.length > 0) {
      lines.push('### 薄弱条款');
      lines.push('');
      lines.push('| 条款编号 | 条款名称 | 风险评分 | 出现频次 | 趋势 |');
      lines.push('|----------|----------|----------|----------|------|');
      for (const wc of profile.weakClauses) {
        lines.push(`| ${wc.clauseId} | ${wc.clauseName} | ${wc.riskScore} | ${wc.frequency} | ${wc.trend} |`);
      }
      lines.push('');
    }

    // 条款检查结果
    if (results.length > 0) {
      lines.push('## 条款检查结果');
      lines.push('');
      lines.push(this.generateClauseTable(clauses, results));
      lines.push('');
    }

    // 整改建议
    if (remediations.length > 0) {
      lines.push('## 整改建议');
      lines.push('');
      lines.push(this.generateRemediationList(remediations));
      lines.push('');
    }

    // 画像摘要
    if (profile.summary) {
      lines.push('## 科室画像摘要');
      lines.push('');
      lines.push(profile.summary);
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * 生成汇总章节
   */
  generateSummarySection(
    depts: DeptData[],
    allResults: Map<string, AuditResult[]>
  ): string {
    const lines: string[] = [];

    lines.push('# 全院质控预检汇总报告');
    lines.push('');
    lines.push(`**生成时间**: ${new Date().toLocaleString('zh-CN')}`);
    lines.push(`**涉及科室**: ${depts.length} 个`);
    lines.push('');

    // 科室风险排名
    lines.push('## 科室风险排名');
    lines.push('');
    const deptRisks = depts.map((dept) => {
      const results = allResults.get(dept.deptCode) || [];
      const avgRisk = results.length > 0
        ? results.reduce((sum, r) => sum + (100 - r.passProbability), 0) / results.length
        : 0;
      return { dept, avgRisk };
    });
    deptRisks.sort((a, b) => b.avgRisk - a.avgRisk);

    lines.push('| 排名 | 科室名称 | 风险评分 | 风险等级 |');
    lines.push('|------|----------|----------|----------|');
    deptRisks.forEach((item, index) => {
      const riskLevel = this.calculateRiskLevel(item.avgRisk);
      const tag = this.getRiskLevelTag(riskLevel);
      lines.push(`| ${index + 1} | ${item.dept.deptName} | ${item.avgRisk.toFixed(1)} | ${tag} |`);
    });
    lines.push('');

    // 风险热力图
    lines.push('## 风险热力图');
    lines.push('');
    lines.push(this.generateRiskHeatmap(depts, allResults));
    lines.push('');

    return lines.join('\n');
  }

  /**
   * 生成全院汇总报告（完整版）
   * 包含：科室风险排名、高风险条款汇总、风险趋势分析、执行摘要
   */
  generateOverallReport(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>,
    allRemediations: Remediation[],
    clauses: Clause[]
  ): string {
    const lines: string[] = [];

    // 报告头部
    lines.push('# 全院质控预检汇总报告');
    lines.push('');
    lines.push(`**生成时间**: ${new Date().toLocaleString('zh-CN')}`);
    lines.push(`**涉及科室**: ${depts.length} 个`);
    lines.push(`**评审条款**: ${clauses.length} 条`);
    lines.push('');

    // ========== 1. 执行摘要（院长/医务科主任最关心的） ==========
    lines.push(this.generateExecutiveSummary(depts, profiles, this.calculateOverallRiskSummary(depts, profiles, allResults, allRemediations, clauses)));
    lines.push('');

    // ========== 2. 科室风险排名 ==========
    lines.push(this.generateDeptRiskRankingTable(depts, profiles, allResults));
    lines.push('');

    // ========== 3. 全院风险热力图（科室 × 条款矩阵） ==========
    lines.push('## 全院风险热力图');
    lines.push('');
    lines.push('### 科室 × 条款风险矩阵');
    lines.push('');
    lines.push(this.generateRiskHeatmap(depts, allResults));
    lines.push('');

    // ========== 4. 高风险条款汇总（多科室共性问题） ==========
    lines.push(this.generateHighRiskClauseSummary(depts, allResults, clauses));
    lines.push('');

    // ========== 5. 风险趋势分析 ==========
    lines.push(this.generateRiskTrendAnalysis(depts, allResults));
    lines.push('');

    // ========== 6. 整改建议优先级汇总 ==========
    lines.push(this.generateRemediationPrioritySummary(allRemediations, clauses));
    lines.push('');

    // ========== 7. 附录：报告解读指南 ==========
    lines.push(this.generateReportGuide());
    lines.push('');

    return lines.join('\n');
  }

  /**
   * 计算全院风险概述
   */
  private calculateOverallRiskSummary(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>,
    allRemediations: Remediation[],
    clauses: Clause[]
  ): OverallRiskSummary {
    let totalRisk = 0;
    let highRiskCount = 0;
    let mediumRiskCount = 0;
    let lowRiskCount = 0;

    for (const profile of profiles) {
      totalRisk += profile.overallRiskScore;
      if (profile.riskLevel === 'high') highRiskCount++;
      else if (profile.riskLevel === 'medium') mediumRiskCount++;
      else lowRiskCount++;
    }

    const avgRisk = profiles.length > 0 ? totalRisk / profiles.length : 0;

    // 找出高风险条款（出现频率高的条款）
    const clauseRiskCount = new Map<string, number>();
    for (const results of Array.from(allResults.values())) {
      for (const r of results) {
        if (r.riskLevel === 'high') {
          clauseRiskCount.set(r.clauseId, (clauseRiskCount.get(r.clauseId) || 0) + 1);
        }
      }
    }
    const highRiskClauses = Array.from(clauseRiskCount.entries())
      .filter(([_, count]) => count >= 2)
      .map(([clauseId, _]) => clauseId);

    // 计算建议优先整改领域
    const categoryCount = new Map<string, number>();
    for (const r of allRemediations) {
      const clause = clauses.find(c => c.id === r.clauseId);
      if (clause) {
        categoryCount.set(clause.category, (categoryCount.get(clause.category) || 0) + 1);
      }
    }
    const priorityAreas = Array.from(categoryCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, _]) => category);

    return {
      averageRiskScore: avgRisk,
      highRiskDeptCount: highRiskCount,
      mediumRiskDeptCount: mediumRiskCount,
      lowRiskDeptCount: lowRiskCount,
      highRiskClauses,
      priorityAreas,
    };
  }

  /**
   * 生成科室风险排名表（详细版）
   */
  private generateDeptRiskRankingTable(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>
  ): string {
    const lines: string[] = [];
    lines.push('## 科室风险排名');

    // 计算每个科室的综合风险评分
    const deptRiskData = depts.map((dept) => {
      const profile = profiles.find(p => p.deptCode === dept.deptCode);
      const results = allResults.get(dept.deptCode) || [];

      // 基于画像的综合风险评分
      const profileRiskScore = profile?.overallRiskScore || 0;

      // 基于审查结果的平均通过概率
      const avgPassProbability = results.length > 0
        ? results.reduce((sum, r) => sum + r.passProbability, 0) / results.length
        : 100;

      // 计算风险评分（100 - 通过概率）
      const auditRiskScore = 100 - avgPassProbability;

      // 综合评分（画像权重60% + 审查结果权重40%）
      const combinedRiskScore = profileRiskScore * 0.6 + auditRiskScore * 0.4;

      return {
        dept,
        profile,
        combinedRiskScore,
        auditRiskScore,
        highRiskClauseCount: results.filter(r => r.riskLevel === 'high').length,
        mediumRiskClauseCount: results.filter(r => r.riskLevel === 'medium').length,
        lowRiskClauseCount: results.filter(r => r.riskLevel === 'low').length,
      };
    });

    // 按综合风险评分降序排列
    deptRiskData.sort((a, b) => b.combinedRiskScore - a.combinedRiskScore);

    lines.push('');
    lines.push('| 排名 | 科室名称 | 科室类型 | 综合风险 | 审查风险 | 高危条款 | 中危条款 | 风险等级 |');
    lines.push('|------|----------|----------|----------|----------|----------|----------|----------|');

    deptRiskData.forEach((item, index) => {
      const riskLevel = this.calculateRiskLevel(item.combinedRiskScore);
      const tag = this.getRiskLevelTag(riskLevel);
      lines.push(
        `| ${index + 1} ` +
        `| ${item.dept.deptName} ` +
        `| ${item.dept.deptType} ` +
        `| ${item.combinedRiskScore.toFixed(1)} ` +
        `| ${item.auditRiskScore.toFixed(1)} ` +
        `| ${item.highRiskClauseCount} ` +
        `| ${item.mediumRiskClauseCount} ` +
        `| ${tag} |`
      );
    });

    lines.push('');
    lines.push('**说明**: 综合风险 = 画像风险评分×60% + 审查风险评分×40%');
    lines.push('');

    // 添加风险分布统计
    const highCount = deptRiskData.filter(d => d.profile?.riskLevel === 'high').length;
    const mediumCount = deptRiskData.filter(d => d.profile?.riskLevel === 'medium').length;
    const lowCount = deptRiskData.filter(d => d.profile?.riskLevel === 'low').length;

    lines.push('### 风险分布统计');
    lines.push('');
    lines.push(`- 🔴 高风险科室: ${highCount} 个 (${((highCount / depts.length) * 100).toFixed(1)}%)`);
    lines.push(`- 🟡 中风险科室: ${mediumCount} 个 (${((mediumCount / depts.length) * 100).toFixed(1)}%)`);
    lines.push(`- 🟢 低风险科室: ${lowCount} 个 (${((lowCount / depts.length) * 100).toFixed(1)}%)`);

    return lines.join('\n');
  }

  /**
   * 生成高风险条款汇总
   */
  private generateHighRiskClauseSummary(
    depts: DeptData[],
    allResults: Map<string, AuditResult[]>,
    clauses: Clause[]
  ): string {
    const lines: string[] = [];
    lines.push('## 高风险条款汇总');
    lines.push('');
    lines.push('### 多科室共性问题（需要院级层面统筹整改）');
    lines.push('');

    // 统计每个条款在不同科室的高风险出现次数
    const clauseHighRiskCount = new Map<string, { count: number; deptNames: string[]; clause: Clause | undefined }>();

    for (const dept of depts) {
      const results = allResults.get(dept.deptCode) || [];
      for (const result of results) {
        if (result.riskLevel === 'high') {
          const existing = clauseHighRiskCount.get(result.clauseId) || { count: 0, deptNames: [], clause: undefined };
          existing.count++;
          if (!existing.deptNames.includes(dept.deptName)) {
            existing.deptNames.push(dept.deptName);
          }
          existing.clause = clauses.find(c => c.id === result.clauseId);
          clauseHighRiskCount.set(result.clauseId, existing);
        }
      }
    }

    // 找出涉及多个科室的高风险条款
    const multiDeptHighRisk = Array.from(clauseHighRiskCount.entries())
      .filter(([_, data]) => data.count >= 2)
      .sort((a, b) => b[1].count - a[1].count);

    if (multiDeptHighRisk.length > 0) {
      lines.push('| 条款编号 | 条款名称 | 类别 | 涉及科室数 | 涉及科室 |');
      lines.push('|----------|----------|------|------------|----------|');

      for (const [clauseId, data] of multiDeptHighRisk) {
        const clauseName = data.clause?.name || clauseId;
        const category = data.clause?.category || '-';
        lines.push(
          `| ${clauseId} ` +
          `| ${clauseName.substring(0, 15)}... ` +
          `| ${category} ` +
          `| ${data.count} ` +
          `| ${data.deptNames.slice(0, 2).join('、')}${data.deptNames.length > 2 ? '等' : ''} |`
        );
      }
      lines.push('');
    } else {
      lines.push('*（暂无多科室共性高风险问题）*');
      lines.push('');
    }

    // 单科室高风险条款
    lines.push('### 单科室高风险条款（需重点关注）');
    lines.push('');

    const singleDeptHighRisk = Array.from(clauseHighRiskCount.entries())
      .filter(([_, data]) => data.count === 1)
      .sort((a, b) => {
        const aClause = a[1].clause;
        const bClause = b[1].clause;
        return (bClause?.weight || 0) - (aClause?.weight || 0);
      })
      .slice(0, 10); // 最多显示10条

    if (singleDeptHighRisk.length > 0) {
      lines.push('| 条款编号 | 条款名称 | 类别 | 权重 | 涉及科室 |');
      lines.push('|----------|----------|------|------|----------|');

      for (const [clauseId, data] of singleDeptHighRisk) {
        const clauseName = data.clause?.name || clauseId;
        const category = data.clause?.category || '-';
        const weight = data.clause?.weight || 0;
        lines.push(
          `| ${clauseId} ` +
          `| ${clauseName.substring(0, 15)}... ` +
          `| ${category} ` +
          `| ${weight} ` +
          `| ${data.deptNames[0]} |`
        );
      }
      lines.push('');
    } else {
      lines.push('*（暂无单科室高风险问题）*');
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * 生成风险趋势分析
   */
  private generateRiskTrendAnalysis(
    depts: DeptData[],
    allResults: Map<string, AuditResult[]>
  ): string {
    const lines: string[] = [];
    lines.push('## 风险趋势分析');
    lines.push('');

    // 按科室类型分组统计风险
    const deptTypeStats = new Map<string, { total: number; high: number; medium: number; low: number }>();

    for (const dept of depts) {
      const results = allResults.get(dept.deptCode) || [];
      const existing = deptTypeStats.get(dept.deptType) || { total: 0, high: 0, medium: 0, low: 0 };
      existing.total += results.length;
      existing.high += results.filter(r => r.riskLevel === 'high').length;
      existing.medium += results.filter(r => r.riskLevel === 'medium').length;
      existing.low += results.filter(r => r.riskLevel === 'low').length;
      deptTypeStats.set(dept.deptType, existing);
    }

    lines.push('### 科室类型风险分布');
    lines.push('');

    const sortedDeptTypes = Array.from(deptTypeStats.entries())
      .sort((a, b) => {
        const aRiskRate = a[1].total > 0 ? a[1].high / a[1].total : 0;
        const bRiskRate = b[1].total > 0 ? b[1].high / b[1].total : 0;
        return bRiskRate - aRiskRate;
      });

    lines.push('| 科室类型 | 总检查项 | 高风险 | 中风险 | 低风险 | 高风险率 |');
    lines.push('|----------|----------|--------|--------|--------|----------|');

    for (const [deptType, stats] of sortedDeptTypes) {
      const highRate = stats.total > 0 ? ((stats.high / stats.total) * 100).toFixed(1) : '0.0';
      lines.push(
        `| ${deptType} ` +
        `| ${stats.total} ` +
        `| ${stats.high} ` +
        `| ${stats.medium} ` +
        `| ${stats.low} ` +
        `| ${highRate}% |`
      );
    }
    lines.push('');

    // 风险集中度分析
    lines.push('### 风险集中度分析');
    lines.push('');

    // 找出高风险条款数量最多的科室
    const deptHighRiskRanking = depts
      .map(dept => ({
        dept,
        highRiskCount: (allResults.get(dept.deptCode) || []).filter(r => r.riskLevel === 'high').length,
      }))
      .sort((a, b) => b.highRiskCount - a.highRiskCount);

    const totalHighRisk = deptHighRiskRanking.reduce((sum, d) => sum + d.highRiskCount, 0);

    if (deptHighRiskRanking.length > 0 && totalHighRisk > 0) {
      lines.push('**高风险条款分布**:');

      // 计算前3个科室的高风险占比
      const top3Count = deptHighRiskRanking.slice(0, 3).reduce((sum, d) => sum + d.highRiskCount, 0);
      const top3Ratio = (top3Count / totalHighRisk * 100).toFixed(1);

      lines.push(`- 前3个科室集中了 ${top3Ratio}% 的高风险条款`);
      lines.push('');

      lines.push('| 排名 | 科室名称 | 高风险条款数 | 占比 |');
      lines.push('|------|----------|--------------|------|');

      deptHighRiskRanking.slice(0, 5).forEach((item, index) => {
        const ratio = (item.highRiskCount / totalHighRisk * 100).toFixed(1);
        lines.push(`| ${index + 1} | ${item.dept.deptName} | ${item.highRiskCount} | ${ratio}% |`);
      });
      lines.push('');
    }

    // 风险模式统计
    lines.push('### 风险模式统计');
    lines.push('');
    const patternStats = new Map<string, number>();
    for (const dept of depts) {
      const results = allResults.get(dept.deptCode) || [];
      for (const result of results) {
        for (const point of result.keyRiskPoints) {
          // 简单提取关键词作为模式
          const pattern = point.substring(0, 20);
          patternStats.set(pattern, (patternStats.get(pattern) || 0) + 1);
        }
      }
    }

    const topPatterns = Array.from(patternStats.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    if (topPatterns.length > 0) {
      lines.push('**高频风险点**:');
      topPatterns.forEach(([pattern, count], index) => {
        lines.push(`${index + 1}. ${pattern}... (出现 ${count} 次)`);
      });
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * 生成整改建议优先级汇总
   */
  private generateRemediationPrioritySummary(
    allRemediations: Remediation[],
    clauses: Clause[]
  ): string {
    const lines: string[] = [];
    lines.push('## 整改建议优先级汇总');
    lines.push('');

    // 按优先级分组统计
    const byPriority = {
      P0: allRemediations.filter(r => r.priority === 'P0'),
      P1: allRemediations.filter(r => r.priority === 'P1'),
      P2: allRemediations.filter(r => r.priority === 'P2'),
    };

    lines.push('### 紧急程度分布');
    lines.push('');
    lines.push(`- 🔴 P0 紧急整改: ${byPriority.P0.length} 条`);
    lines.push(`- 🟡 P1 重点整改: ${byPriority.P1.length} 条`);
    lines.push(`- 🟢 P2 常规整改: ${byPriority.P2.length} 条`);
    lines.push('');

    // 按类别统计
    lines.push('### 按类别分布');
    lines.push('');

    const categoryCount = new Map<string, { P0: number; P1: number; P2: number }>();
    for (const r of allRemediations) {
      const clause = clauses.find(c => c.id === r.clauseId);
      const category = clause?.category || '其他';
      const existing = categoryCount.get(category) || { P0: 0, P1: 0, P2: 0 };
      if (r.priority === 'P0') existing.P0++;
      else if (r.priority === 'P1') existing.P1++;
      else existing.P2++;
      categoryCount.set(category, existing);
    }

    lines.push('| 类别 | P0 | P1 | P2 | 合计 |');
    lines.push('|------|----|----|----|------|');

    const sortedCategories = Array.from(categoryCount.entries())
      .sort((a, b) => {
        const aTotal = a[1].P0 + a[1].P1 + a[1].P2;
        const bTotal = b[1].P0 + b[1].P1 + b[1].P2;
        return bTotal - aTotal;
      });

    for (const [category, counts] of sortedCategories) {
      const total = counts.P0 + counts.P1 + counts.P2;
      lines.push(`| ${category} | ${counts.P0} | ${counts.P1} | ${counts.P2} | ${total} |`);
    }
    lines.push('');

    // 预计整改周期汇总
    lines.push('### 预计整改周期汇总');
    lines.push('');

    const totalDays = allRemediations.reduce((sum, r) => sum + r.estimatedDays, 0);
    const avgDays = allRemediations.length > 0 ? (totalDays / allRemediations.length).toFixed(1) : '0';
    const maxDays = allRemediations.length > 0
      ? Math.max(...allRemediations.map(r => r.estimatedDays))
      : 0;

    lines.push(`- 平均整改周期: ${avgDays} 天`);
    lines.push(`- 最长整改周期: ${maxDays} 天`);
    lines.push(`- 总整改工作量: ${totalDays} 人/天`);
    lines.push('');

    return lines.join('\n');
  }

  /**
   * 生成报告解读指南
   */
  private generateReportGuide(): string {
    const lines: string[] = [];
    lines.push('## 报告解读指南');
    lines.push('');
    lines.push('### 如何阅读本报告');
    lines.push('');
    lines.push('1. **执行摘要**: 快速了解全院整体风险状况和重点关注领域');
    lines.push('2. **科室风险排名**: 查看各科室综合风险评分，了解相对风险水平');
    lines.push('3. **风险热力图**: 通过科室×条款矩阵直观识别风险分布');
    lines.push('4. **高风险条款汇总**: 识别需要院级层面统筹整改的共性问题');
    lines.push('5. **风险趋势分析**: 了解风险集中度和主要风险模式');
    lines.push('6. **整改建议优先级**: 按紧急程度整理整改任务');
    lines.push('');
    lines.push('### 风险等级说明');
    lines.push('');
    lines.push('| 风险等级 | 评分范围 | 含义 | 建议 |');
    lines.push('|----------|----------|------|------|');
    lines.push('| 🔴 高风险 | ≥70分 | 存在严重问题，需要立即整改 | 优先安排资源整改 |');
    lines.push('| 🟡 中风险 | 40-69分 | 存在一定问题，需要重点关注 | 制定整改计划 |');
    lines.push('| 🟢 低风险 | <40分 | 基本达标，继续保持 | 常规监督 |');
    lines.push('');
    lines.push('### 整改优先级说明');
    lines.push('');
    lines.push('| 优先级 | 说明 | 整改周期 |');
    lines.push('|--------|------|----------|');
    lines.push('| 🔴 P0 | 紧急整改，影响评审或安全 | ≤7天 |');
    lines.push('| 🟡 P1 | 重点整改，需要科级协调 | ≤30天 |');
    lines.push('| 🟢 P2 | 常规整改，常规工作范畴 | ≤90天 |');
    lines.push('');
    lines.push('### 下一步行动');
    lines.push('');
    lines.push('**Step 1: 确认重点科室**');
    lines.push('');
    lines.push('- 根据科室风险排名，确认本轮重点关注的高风险科室');
    lines.push('- 高风险科室（如有）建议科室主任牵头成立整改小组');
    lines.push('- 中风险科室建议科室负责人制定整改计划');
    lines.push('');
    lines.push('**Step 2: 分析高风险条款**');
    lines.push('');
    lines.push('- 查看高风险条款汇总，识别多科室共性问题和单科室个性问题');
    lines.push('- 共性问题建议院级层面统筹整改，统一标准、统一培训');
    lines.push('- 个性问题由相关科室单独制定整改方案');
    lines.push('');
    lines.push('**Step 3: 制定整改计划**');
    lines.push('');
    lines.push('- 优先处理 P0 级别（紧急整改）事项，7天内完成');
    lines.push('- P1 级别（重点整改）纳入科室月度工作计划，30天内完成');
    lines.push('- P2 级别（常规整改）列入季度整改计划，90天内完成');
    lines.push('- 为每项整改任务指定责任人、整改措施和完成时限');
    lines.push('');
    lines.push('**Step 4: 落实整改措施**');
    lines.push('');
    lines.push('- 按照整改建议落实具体措施');
    lines.push('- 建立整改台账，记录整改进展');
    lines.push('- 定期自查整改效果，确保措施有效');
    lines.push('- 如遇资源或协调问题，及时向上级反馈');
    lines.push('');
    lines.push('**Step 5: 复查验证**');
    lines.push('');
    lines.push('- 整改完成后，使用本工具再次运行预检');
    lines.push('- 对比整改前后报告，验证改善效果');
    lines.push('- 对仍存在的风险点继续跟进整改');
    lines.push('- 将整改经验固化为科室标准操作规程（SOP）');
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push('**免责声明**: 本报告由系统基于历史数据自动生成，仅供参考。实际评审结果以官方检查为准。建议结合现场实际情况进行复核。');

    return lines.join('\n');
  }

  /**
   * 生成风险热力图（ASCII格式）
   */
  generateRiskHeatmap(
    depts: DeptData[],
    allResults: Map<string, AuditResult[]>
  ): string {
    const lines: string[] = [];

    // 收集所有条款ID
    const allClauseIds = new Set<string>();
    for (const results of Array.from(allResults.values())) {
      for (const r of results) {
        allClauseIds.add(r.clauseId);
      }
    }
    const clauseIds = Array.from(allClauseIds).sort();

    if (clauseIds.length === 0 || depts.length === 0) {
      return '*（暂无数据）*';
    }

    // 生成热力图
    // 表头
    lines.push('```');
    const header = '科室/条款'.padEnd(15) + '|' +
      clauseIds.map(id => id.padEnd(8)).join('|') + '|';
    lines.push(header);
    lines.push('-' .repeat(header.length));
    lines.push('');

    // 数据行
    for (const dept of depts) {
      const results = allResults.get(dept.deptCode) || [];
      const resultMap = new Map(results.map(r => [r.clauseId, r]));

      const row = dept.deptName.substring(0, 12).padEnd(15) + '|';
      const cellStr = clauseIds.map(id => {
        const result = resultMap.get(id);
        if (!result) {
          return '  -   '.padEnd(8);
        }
        const risk = 100 - result.passProbability;
        const tag = this.getHeatmapTag(this.calculateRiskLevel(risk));
        return tag.padEnd(8);
      }).join('|') + '|';
      lines.push(cellStr);
    }

    lines.push('');
    lines.push('图例: [高风险] [中风险] [低风险] [未检查]');
    lines.push('```');
    lines.push('');

    return lines.join('\n');
  }

  /**
   * 生成条款检查结果表
   */
  generateClauseTable(clauses: Clause[], results: AuditResult[]): string {
    if (results.length === 0) {
      return '*（暂无检查结果）*';
    }

    const lines: string[] = [];
    const clauseMap = new Map(clauses.map(c => [c.id, c]));

    lines.push('| 条款编号 | 条款名称 | 通过概率 | 风险等级 | 预估得分 | 关键风险点 |');
    lines.push('|----------|----------|----------|----------|----------|----------|');

    for (const result of results) {
      const clause = clauseMap.get(result.clauseId);
      const clauseName = clause?.name || result.clauseId;
      const riskTag = this.getRiskLevelTag(result.riskLevel);
      const keyPoints = result.keyRiskPoints.slice(0, 2).join('; ') || '-';

      lines.push(
        `| ${result.clauseCode || result.clauseId} ` +
        `| ${clauseName.substring(0, 15)} ` +
        `| ${result.passProbability.toFixed(0)}% ` +
        `| ${riskTag} ` +
        `| ${result.estimatedScore}/${result.estimatedFullScore} ` +
        `| ${keyPoints} |`
      );
    }

    return lines.join('\n');
  }

  /**
   * 生成整改建议列表
   */
  generateRemediationList(remediations: Remediation[]): string {
    if (remediations.length === 0) {
      return '*（暂无整改建议）*';
    }

    // 按优先级排序
    const sorted = this.prioritizeRemediations(remediations);

    const lines: string[] = [];

    // 按优先级分组输出
    const byPriority = this.groupByPriority(sorted);

    for (const [priority, items] of Object.entries(byPriority)) {
      if (items.length === 0) continue;

      const priorityLabel = this.getPriorityLabel(priority as Priority);
      lines.push(`### ${priorityLabel}`);
      lines.push('');

      for (const r of items) {
        lines.push(`#### ${r.clauseId}: ${r.problemDescription}`);
        lines.push('');
        lines.push(`- **整改建议**: ${r.remediationSuggestion}`);
        lines.push(`- **优先级**: ${priorityLabel}`);
        lines.push(`- **预计整改周期**: ${r.estimatedDays} 天`);
        if (r.requiredResources) {
          lines.push(`- **所需资源**: ${r.requiredResources}`);
        }
        if (r.responsiblePerson) {
          lines.push(`- **责任部门**: ${r.responsiblePerson}`);
        }
        lines.push(`- **整改目标**: ${r.remediationGoal}`);
        lines.push('');
      }
    }

    return lines.join('\n');
  }

  /**
   * 优先整改建议排序
   */
  prioritizeRemediations(remediations: Remediation[]): Remediation[] {
    const priorityOrder: Record<Priority, number> = { P0: 0, P1: 1, P2: 2 };

    return [...remediations].sort((a, b) => {
      // 先按优先级
      const pDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
      if (pDiff !== 0) return pDiff;
      // 再按整改周期
      return a.estimatedDays - b.estimatedDays;
    });
  }

  /**
   * 按优先级分组
   */
  private groupByPriority(remediations: Remediation[]): Record<Priority, Remediation[]> {
    return {
      P0: remediations.filter(r => r.priority === 'P0'),
      P1: remediations.filter(r => r.priority === 'P1'),
      P2: remediations.filter(r => r.priority === 'P2'),
    };
  }

  /**
   * 保存报告到文件
   */
  async saveReport(content: string, filename: string): Promise<void> {
    // 确保输出目录存在
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }

    const filePath = path.join(this.outputDir, filename);
    fs.writeFileSync(filePath, content, 'utf-8');
    console.log(`报告已保存: ${filePath}`);
  }

  /**
   * 生成 HTML 报告
   */
  generateHTMLReport(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>,
    allRemediations: Remediation[],
    clauses: Clause[]
  ): string {
    const lines: string[] = [];

    // HTML 文档头部
    lines.push('<!DOCTYPE html>');
    lines.push('<html lang="zh-CN">');
    lines.push('<head>');
    lines.push('  <meta charset="UTF-8">');
    lines.push('  <meta name="viewport" content="width=device-width, initial-scale=1.0">');
    lines.push('  <title>质控自动驾驶预检报告</title>');
    lines.push('  <style>');
    lines.push(this.getHTMLStyles());
    lines.push('  </style>');
    lines.push('</head>');
    lines.push('<body>');

    // 报告头部
    lines.push('  <header class="report-header">');
    lines.push('    <h1>🏥 质控自动驾驶预检报告</h1>');
    lines.push(`    <p class="report-meta">生成时间: ${new Date().toLocaleString('zh-CN')} | 涉及科室: ${depts.length} 个 | 评审条款: ${clauses.length} 条</p>`);
    lines.push('  </header>');

    // 执行摘要（可折叠）
    lines.push('  <details class="section" open>');
    lines.push('    <summary class="section-title">📊 执行摘要</summary>');
    lines.push('    <div class="section-content">');
    lines.push(this.generateExecutiveSummaryHTML(depts, profiles, this.calculateOverallRiskSummary(depts, profiles, allResults, allRemediations, clauses)));
    lines.push('    </div>');
    lines.push('  </details>');

    // 科室风险排名（可折叠）
    lines.push('  <details class="section" open>');
    lines.push('    <summary class="section-title">🏆 科室风险排名</summary>');
    lines.push('    <div class="section-content">');
    lines.push(this.generateDeptRiskRankingHTML(depts, profiles, allResults));
    lines.push('    </div>');
    lines.push('  </details>');

    // 风险热力图（可折叠）
    lines.push('  <details class="section">');
    lines.push('    <summary class="section-title">🔥 风险热力图</summary>');
    lines.push('    <div class="section-content">');
    lines.push(this.generateRiskHeatmapHTML(depts, allResults, clauses));
    lines.push('    </div>');
    lines.push('  </details>');

    // 高风险条款汇总（可折叠）
    lines.push('  <details class="section">');
    lines.push('    <summary class="section-title">⚠️ 高风险条款汇总</summary>');
    lines.push('    <div class="section-content">');
    lines.push(this.generateHighRiskClauseSummaryHTML(depts, allResults, clauses));
    lines.push('    </div>');
    lines.push('  </details>');

    // 整改建议（可折叠）
    lines.push('  <details class="section">');
    lines.push('    <summary class="section-title">📋 整改建议汇总</summary>');
    lines.push('    <div class="section-content">');
    lines.push(this.generateRemediationSummaryHTML(allRemediations, clauses));
    lines.push('    </div>');
    lines.push('  </details>');

    // 各科室详情
    lines.push('  <details class="section" open>');
    lines.push('    <summary class="section-title">📁 各科室详情</summary>');
    lines.push('    <div class="section-content">');
    for (const dept of depts) {
      const profile = profiles.find(p => p.deptCode === dept.deptCode);
      const results = allResults.get(dept.deptCode) || [];
      const remediations = allRemediations.filter(r => r.deptCode === dept.deptCode);
      if (profile) {
        lines.push(this.generateDeptDetailHTML(dept, profile, results, remediations, clauses));
      }
    }
    lines.push('    </div>');
    lines.push('  </details>');

    // 报告解读指南
    lines.push('  <details class="section">');
    lines.push('    <summary class="section-title">📖 报告解读指南</summary>');
    lines.push('    <div class="section-content">');
    lines.push(this.generateReportGuideHTML());
    lines.push('    </div>');
    lines.push('  </details>');

    // 页脚
    lines.push('  <footer class="report-footer">');
    lines.push('    <p><strong>免责声明</strong>: 本报告由系统基于历史数据自动生成，仅供参考。实际评审结果以官方检查为准。</p>');
    lines.push('    <p>建议结合现场实际情况进行复核。</p>');
    lines.push('  </footer>');

    lines.push('</body>');
    lines.push('</html>');

    return lines.join('\n');
  }

  /**
   * 获取 HTML 样式
   */
  private getHTMLStyles(): string {
    return `
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 1200px;
      margin: 0 auto;
      padding: 20px;
      background: #f5f5f5;
    }
    .report-header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      border-radius: 10px;
      margin-bottom: 20px;
      text-align: center;
    }
    .report-header h1 {
      font-size: 2em;
      margin-bottom: 10px;
    }
    .report-meta {
      opacity: 0.9;
      font-size: 0.9em;
    }
    .section {
      background: white;
      border-radius: 8px;
      margin-bottom: 15px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    .section-title {
      background: #f8f9fa;
      padding: 15px 20px;
      font-size: 1.2em;
      font-weight: 600;
      cursor: pointer;
      border-left: 4px solid #667eea;
      list-style: none;
    }
    .section-title::-webkit-details-marker {
      display: none;
    }
    .section-title:before {
      content: "▶ ";
      font-size: 0.8em;
      transition: transform 0.2s;
    }
    details[open] .section-title:before {
      transform: rotate(90deg);
    }
    .section-content {
      padding: 20px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 15px 0;
    }
    th, td {
      padding: 12px;
      text-align: left;
      border-bottom: 1px solid #e0e0e0;
    }
    th {
      background: #f8f9fa;
      font-weight: 600;
    }
    tr:hover {
      background: #f8f9fa;
    }
    .risk-high {
      color: #dc3545;
      font-weight: 600;
    }
    .risk-medium {
      color: #ffc107;
      font-weight: 600;
    }
    .risk-low {
      color: #28a745;
      font-weight: 600;
    }
    .risk-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 0.85em;
      font-weight: 600;
    }
    .risk-badge.high {
      background: #f8d7da;
      color: #721c24;
    }
    .risk-badge.medium {
      background: #fff3cd;
      color: #856404;
    }
    .risk-badge.low {
      background: #d4edda;
      color: #155724;
    }
    .heatmap-table {
      font-size: 0.85em;
    }
    .heatmap-table th, .heatmap-table td {
      padding: 8px;
      text-align: center;
      min-width: 60px;
    }
    .heatmap-high {
      background: #f8d7da;
      color: #721c24;
    }
    .heatmap-medium {
      background: #fff3cd;
      color: #856404;
    }
    .heatmap-low {
      background: #d4edda;
      color: #155724;
    }
    .heatmap-none {
      background: #e9ecef;
      color: #6c757d;
    }
    .priority-badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 20px;
      font-size: 0.85em;
      font-weight: 600;
    }
    .priority-badge.P0 {
      background: #f8d7da;
      color: #721c24;
    }
    .priority-badge.P1 {
      background: #fff3cd;
      color: #856404;
    }
    .priority-badge.P2 {
      background: #d4edda;
      color: #155724;
    }
    .dept-card {
      background: #f8f9fa;
      border-radius: 8px;
      padding: 15px;
      margin-bottom: 15px;
      border-left: 4px solid #667eea;
    }
    .dept-card h4 {
      margin-bottom: 10px;
      color: #333;
    }
    .dept-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin-bottom: 15px;
    }
    .stat-item {
      background: white;
      padding: 10px;
      border-radius: 5px;
      text-align: center;
    }
    .stat-label {
      font-size: 0.8em;
      color: #666;
    }
    .stat-value {
      font-size: 1.2em;
      font-weight: 600;
    }
    .report-footer {
      margin-top: 30px;
      padding: 20px;
      background: #f8f9fa;
      border-radius: 8px;
      text-align: center;
      font-size: 0.9em;
      color: #666;
    }
    .report-footer p {
      margin: 5px 0;
    }
    .guide-section {
      margin-bottom: 20px;
    }
    .guide-section h4 {
      margin-bottom: 10px;
      color: #333;
    }
    .guide-section ul {
      padding-left: 20px;
    }
    .guide-section li {
      margin-bottom: 5px;
    }
    @media print {
      body {
        background: white;
        padding: 0;
      }
      .section {
        box-shadow: none;
        break-inside: avoid;
      }
      details .section-content {
        display: block !important;
      }
      .report-footer {
        position: fixed;
        bottom: 0;
        width: 100%;
      }
    }
    `.replace(/\s+/g, ' ').trim();
  }

  /**
   * 生成执行摘要 HTML
   */
  private generateExecutiveSummaryHTML(
    depts: DeptData[],
    profiles: DeptProfile[],
    summary: OverallRiskSummary
  ): string {
    const lines: string[] = [];
    lines.push('    <div class="executive-summary">');
    lines.push(`      <p>本报告基于 <strong>${depts.length}</strong> 个科室的历史质控数据，对 <strong>${summary.highRiskClauses.length}</strong> 个条款进行了预检分析。</p>`);
    lines.push('      <div class="dept-stats">');
    lines.push('        <div class="stat-item">');
    lines.push(`          <div class="stat-label">高风险科室</div>`);
    lines.push(`          <div class="stat-value risk-high">${summary.highRiskDeptCount} 个</div>`);
    lines.push('        </div>');
    lines.push('        <div class="stat-item">');
    lines.push(`          <div class="stat-label">中风险科室</div>`);
    lines.push(`          <div class="stat-value risk-medium">${summary.mediumRiskDeptCount} 个</div>`);
    lines.push('        </div>');
    lines.push('        <div class="stat-item">');
    lines.push(`          <div class="stat-label">低风险科室</div>`);
    lines.push(`          <div class="stat-value risk-low">${summary.lowRiskDeptCount} 个</div>`);
    lines.push('        </div>');
    lines.push('        <div class="stat-item">');
    lines.push(`          <div class="stat-label">平均风险评分</div>`);
    lines.push(`          <div class="stat-value">${summary.averageRiskScore.toFixed(1)}</div>`);
    lines.push('        </div>');
    lines.push('      </div>');

    if (summary.highRiskDeptCount > 0) {
      lines.push(`      <p class="alert-high">⚠️ 重点关注: 现有 <strong>${summary.highRiskDeptCount}</strong> 个高风险科室，建议优先安排整改。</p>`);
    }
    if (summary.priorityAreas.length > 0) {
      lines.push(`      <p class="alert-medium">📌 整改重点领域: <strong>${summary.priorityAreas.join('、')}</strong> 等环节需要加强管理。</p>`);
    }
    lines.push('    </div>');
    return lines.join('\n');
  }

  /**
   * 生成科室风险排名 HTML
   */
  private generateDeptRiskRankingHTML(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>
  ): string {
    const lines: string[] = [];

    // 计算每个科室的风险评分
    const deptRiskData = depts.map((dept) => {
      const profile = profiles.find(p => p.deptCode === dept.deptCode);
      const results = allResults.get(dept.deptCode) || [];
      const avgPassProbability = results.length > 0
        ? results.reduce((sum, r) => sum + r.passProbability, 0) / results.length
        : 100;
      const auditRiskScore = 100 - avgPassProbability;
      const combinedRiskScore = (profile?.overallRiskScore || 0) * 0.6 + auditRiskScore * 0.4;
      return { dept, profile, combinedRiskScore, highRiskCount: results.filter(r => r.riskLevel === 'high').length };
    });
    deptRiskData.sort((a, b) => b.combinedRiskScore - a.combinedRiskScore);

    lines.push('    <table>');
    lines.push('      <thead>');
    lines.push('        <tr>');
    lines.push('          <th>排名</th><th>科室名称</th><th>科室类型</th><th>综合风险</th><th>高危条款</th><th>风险等级</th>');
    lines.push('        </tr>');
    lines.push('      </thead>');
    lines.push('      <tbody>');

    deptRiskData.forEach((item, index) => {
      const riskLevel = this.calculateRiskLevel(item.combinedRiskScore);
      const riskClass = riskLevel === 'high' ? 'risk-high' : riskLevel === 'medium' ? 'risk-medium' : 'risk-low';
      lines.push('        <tr>');
      lines.push(`          <td>${index + 1}</td>`);
      lines.push(`          <td>${item.dept.deptName}</td>`);
      lines.push(`          <td>${item.dept.deptType}</td>`);
      lines.push(`          <td class="${riskClass}">${item.combinedRiskScore.toFixed(1)}</td>`);
      lines.push(`          <td>${item.highRiskCount}</td>`);
      lines.push(`          <td><span class="risk-badge ${riskLevel}">${this.getRiskLevelLabel(riskLevel)}</span></td>`);
      lines.push('        </tr>');
    });

    lines.push('      </tbody>');
    lines.push('    </table>');
    return lines.join('\n');
  }

  /**
   * 生成风险热力图 HTML
   */
  private generateRiskHeatmapHTML(
    depts: DeptData[],
    allResults: Map<string, AuditResult[]>,
    clauses: Clause[]
  ): string {
    const lines: string[] = [];
    const allClauseIds = Array.from(new Set(Array.from(allResults.values()).flat().map(r => r.clauseId))).sort();

    if (allClauseIds.length === 0) {
      return '<p>（暂无数据）</p>';
    }

    lines.push('    <table class="heatmap-table">');
    lines.push('      <thead>');
    lines.push('        <tr>');
    lines.push('          <th>科室</th>');
    for (const clauseId of allClauseIds.slice(0, 10)) {
      lines.push(`          <th>${clauseId}</th>`);
    }
    if (allClauseIds.length > 10) {
      lines.push('          <th>...</th>');
    }
    lines.push('        </tr>');
    lines.push('      </thead>');
    lines.push('      <tbody>');

    for (const dept of depts) {
      const results = allResults.get(dept.deptCode) || [];
      const resultMap = new Map(results.map(r => [r.clauseId, r]));

      lines.push('        <tr>');
      lines.push(`          <td><strong>${dept.deptName.substring(0, 8)}</strong></td>`);

      for (const clauseId of allClauseIds.slice(0, 10)) {
        const result = resultMap.get(clauseId);
        if (!result) {
          lines.push('          <td class="heatmap-none">-</td>');
        } else {
          const riskClass = result.riskLevel === 'high' ? 'heatmap-high' : result.riskLevel === 'medium' ? 'heatmap-medium' : 'heatmap-low';
          lines.push(`          <td class="${riskClass}">${(100 - result.passProbability).toFixed(0)}</td>`);
        }
      }
      if (allClauseIds.length > 10) {
        lines.push('          <td>...</td>');
      }
      lines.push('        </tr>');
    }

    lines.push('      </tbody>');
    lines.push('    </table>');
    lines.push('    <p class="heatmap-legend">');
    lines.push('      <span class="heatmap-high">高风险</span> ');
    lines.push('      <span class="heatmap-medium">中风险</span> ');
    lines.push('      <span class="heatmap-low">低风险</span> ');
    lines.push('      <span class="heatmap-none">未检查</span>');
    lines.push('    </p>');
    return lines.join('\n');
  }

  /**
   * 生成高风险条款汇总 HTML
   */
  private generateHighRiskClauseSummaryHTML(
    depts: DeptData[],
    allResults: Map<string, AuditResult[]>,
    clauses: Clause[]
  ): string {
    const lines: string[] = [];
    const clauseHighRiskCount = new Map<string, { count: number; deptNames: string[]; clause: Clause | undefined }>();

    for (const dept of depts) {
      const results = allResults.get(dept.deptCode) || [];
      for (const result of results) {
        if (result.riskLevel === 'high') {
          const existing = clauseHighRiskCount.get(result.clauseId) || { count: 0, deptNames: [], clause: undefined };
          existing.count++;
          if (!existing.deptNames.includes(dept.deptName)) {
            existing.deptNames.push(dept.deptName);
          }
          existing.clause = clauses.find(c => c.id === result.clauseId);
          clauseHighRiskCount.set(result.clauseId, existing);
        }
      }
    }

    const multiDeptHighRisk = Array.from(clauseHighRiskCount.entries())
      .filter(([_, data]) => data.count >= 2)
      .sort((a, b) => b[1].count - a[1].count);

    if (multiDeptHighRisk.length > 0) {
      lines.push('    <h4>多科室共性问题（需要院级层面统筹整改）</h4>');
      lines.push('    <table>');
      lines.push('      <thead><tr><th>条款</th><th>类别</th><th>涉及科室数</th><th>涉及科室</th></tr></thead>');
      lines.push('      <tbody>');
      for (const [clauseId, data] of multiDeptHighRisk) {
        lines.push('        <tr>');
        lines.push(`          <td>${data.clause?.name || clauseId}</td>`);
        lines.push(`          <td>${data.clause?.category || '-'}</td>`);
        lines.push(`          <td class="risk-high">${data.count}</td>`);
        lines.push(`          <td>${data.deptNames.join('、')}</td>`);
        lines.push('        </tr>');
      }
      lines.push('      </tbody>');
      lines.push('    </table>');
    } else {
      lines.push('    <p>（暂无多科室共性高风险问题）</p>');
    }

    return lines.join('\n');
  }

  /**
   * 生成整改建议汇总 HTML
   */
  private generateRemediationSummaryHTML(
    allRemediations: Remediation[],
    clauses: Clause[]
  ): string {
    const lines: string[] = [];
    const byPriority = {
      P0: allRemediations.filter(r => r.priority === 'P0'),
      P1: allRemediations.filter(r => r.priority === 'P1'),
      P2: allRemediations.filter(r => r.priority === 'P2'),
    };

    lines.push('    <div class="dept-stats">');
    lines.push('      <div class="stat-item"><div class="stat-label">🔴 P0 紧急整改</div><div class="stat-value risk-high">' + byPriority.P0.length + ' 条</div></div>');
    lines.push('      <div class="stat-item"><div class="stat-label">🟡 P1 重点整改</div><div class="stat-value risk-medium">' + byPriority.P1.length + ' 条</div></div>');
    lines.push('      <div class="stat-item"><div class="stat-label">🟢 P2 常规整改</div><div class="stat-value risk-low">' + byPriority.P2.length + ' 条</div></div>');
    lines.push('    </div>');

    const totalDays = allRemediations.reduce((sum, r) => sum + r.estimatedDays, 0);
    const avgDays = allRemediations.length > 0 ? (totalDays / allRemediations.length).toFixed(1) : '0';

    lines.push('    <p>平均整改周期: <strong>' + avgDays + '</strong> 天 | 总整改工作量: <strong>' + totalDays + '</strong> 人/天</p>');

    return lines.join('\n');
  }

  /**
   * 生成科室详情 HTML
   */
  private generateDeptDetailHTML(
    dept: DeptData,
    profile: DeptProfile,
    results: AuditResult[],
    remediations: Remediation[],
    clauses: Clause[]
  ): string {
    const lines: string[] = [];
    lines.push('      <details class="dept-card" open>');
    lines.push('        <summary class="section-title">' + dept.deptName + ' <span class="risk-badge ' + profile.riskLevel + '">' + this.getRiskLevelLabel(profile.riskLevel) + '</span></summary>');
    lines.push('        <div class="section-content">');
    lines.push('          <div class="dept-stats">');
    lines.push('            <div class="stat-item"><div class="stat-label">综合风险评分</div><div class="stat-value">' + profile.overallRiskScore.toFixed(1) + '</div></div>');
    lines.push('            <div class="stat-item"><div class="stat-label">床位数</div><div class="stat-value">' + dept.bedCount + '</div></div>');
    lines.push('            <div class="stat-item"><div class="stat-label">职工人数</div><div class="stat-value">' + dept.staffCount + '</div></div>');
    lines.push('            <div class="stat-item"><div class="stat-label">整改完成率</div><div class="stat-value">' + (profile.remediationCompletionRate * 100).toFixed(0) + '%</div></div>');
    lines.push('          </div>');

    if (profile.riskPatterns.length > 0) {
      lines.push('          <p><strong>风险模式:</strong> ' + profile.riskPatterns.join('、') + '</p>');
    }

    if (remediations.length > 0) {
      lines.push('          <h4>整改建议</h4>');
      for (const r of remediations.slice(0, 3)) {
        lines.push('          <div class="remediation-item">');
        lines.push('            <span class="priority-badge ' + r.priority + '">' + r.priority + '</span>');
        lines.push('            <strong>' + r.clauseId + ':</strong> ' + r.problemDescription);
        lines.push('            <br><small>建议: ' + r.remediationSuggestion.substring(0, 50) + '...</small>');
        lines.push('          </div>');
      }
    }

    lines.push('        </div>');
    lines.push('      </details>');
    return lines.join('\n');
  }

  /**
   * 生成报告解读指南 HTML
   */
  private generateReportGuideHTML(): string {
    const lines: string[] = [];
    lines.push('    <div class="guide-section">');
    lines.push('      <h4>风险等级说明</h4>');
    lines.push('      <ul>');
    lines.push('        <li><span class="risk-badge high">高风险 ≥70分</span> 存在严重问题，需要立即整改</li>');
    lines.push('        <li><span class="risk-badge medium">中风险 40-69分</span> 存在一定问题，需要重点关注</li>');
    lines.push('        <li><span class="risk-badge low">低风险 &lt;40分</span> 基本达标，继续保持</li>');
    lines.push('      </ul>');
    lines.push('    </div>');
    lines.push('    <div class="guide-section">');
    lines.push('      <h4>整改优先级说明</h4>');
    lines.push('      <ul>');
    lines.push('        <li><span class="priority-badge P0">P0 紧急整改</span> ≤7天，影响评审或安全</li>');
    lines.push('        <li><span class="priority-badge P1">P1 重点整改</span> ≤30天，需要科级协调</li>');
    lines.push('        <li><span class="priority-badge P2">P2 常规整改</span> ≤90天，常规工作范畴</li>');
    lines.push('      </ul>');
    lines.push('    </div>');
    lines.push('    <div class="guide-section">');
    lines.push('      <h4>下一步行动</h4>');
    lines.push('      <ol>');
    lines.push('        <li><strong>确认重点科室</strong>：根据科室风险排名，确认本轮重点关注的高风险科室，高风险科室建议科室主任牵头成立整改小组</li>');
    lines.push('        <li><strong>分析高风险条款</strong>：识别多科室共性问题和单科室个性问题，共性问题建议院级层面统筹整改</li>');
    lines.push('        <li><strong>制定整改计划</strong>：优先处理P0级别（7天内），P1级别（30天内），P2级别（90天内），指定责任人</li>');
    lines.push('        <li><strong>落实整改措施</strong>：建立整改台账，定期自查整改效果，如遇问题及时反馈</li>');
    lines.push('        <li><strong>复查验证</strong>：再次运行预检对比改善效果，将整改经验固化为科室SOP</li>');
    lines.push('      </ol>');
    lines.push('    </div>');
    return lines.join('\n');
  }

  /**
   * 保存 HTML 报告到文件
   */
  async saveHTMLReport(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>,
    allRemediations: Remediation[],
    clauses: Clause[],
    filename: string
  ): Promise<void> {
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }

    const htmlContent = this.generateHTMLReport(depts, profiles, allResults, allRemediations, clauses);
    const filePath = path.join(this.outputDir, filename);
    fs.writeFileSync(filePath, htmlContent, 'utf-8');
    console.log(`HTML 报告已保存: ${filePath}`);
  }

  /**
   * 获取风险等级标签
   */
  private getRiskLevelLabel(level: RiskLevel): string {
    const labels: Record<RiskLevel, string> = {
      high: '高风险',
      medium: '中风险',
      low: '低风险',
    };
    return labels[level];
  }

  /**
   * 生成完整报告数据
   */
  generateReportData(
    depts: DeptData[],
    profiles: DeptProfile[],
    allResults: Map<string, AuditResult[]>,
    allRemediations: Remediation[],
    clauses: Clause[]
  ): ReportData {
    // 计算全院风险概述
    let totalRisk = 0;
    let highRiskCount = 0;
    let mediumRiskCount = 0;
    let lowRiskCount = 0;

    for (const profile of profiles) {
      totalRisk += profile.overallRiskScore;
      if (profile.riskLevel === 'high') highRiskCount++;
      else if (profile.riskLevel === 'medium') mediumRiskCount++;
      else lowRiskCount++;
    }

    const avgRisk = profiles.length > 0 ? totalRisk / profiles.length : 0;

    // 找出高风险条款（出现频率高的条款）
    const clauseRiskCount = new Map<string, number>();
    for (const results of Array.from(allResults.values())) {
      for (const r of results) {
        if (r.riskLevel === 'high') {
          clauseRiskCount.set(r.clauseId, (clauseRiskCount.get(r.clauseId) || 0) + 1);
        }
      }
    }
    const highRiskClauses = Array.from(clauseRiskCount.entries())
      .filter(([_, count]) => count >= 2)
      .map(([clauseId, _]) => clauseId);

    // 计算建议优先整改领域
    const categoryCount = new Map<string, number>();
    for (const r of allRemediations) {
      const clause = clauses.find(c => c.id === r.clauseId);
      if (clause) {
        categoryCount.set(clause.category, (categoryCount.get(clause.category) || 0) + 1);
      }
    }
    const priorityAreas = Array.from(categoryCount.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category, _]) => category);

    const overallRiskSummary: OverallRiskSummary = {
      averageRiskScore: avgRisk,
      highRiskDeptCount: highRiskCount,
      mediumRiskDeptCount: mediumRiskCount,
      lowRiskDeptCount: lowRiskCount,
      highRiskClauses,
      priorityAreas,
    };

    // 生成执行摘要
    const executiveSummary = this.generateExecutiveSummary(depts, profiles, overallRiskSummary);

    return {
      title: '质控自动驾驶预检报告',
      generatedAt: new Date().toISOString(),
      version: '1.0.0',
      deptCount: depts.length,
      clauseCount: clauses.length,
      deptProfiles: profiles,
      auditResults: Array.from(allResults.values()).flat(),
      remediations: allRemediations,
      overallRiskSummary,
      executiveSummary,
    };
  }

  /**
   * 生成执行摘要
   */
  private generateExecutiveSummary(
    depts: DeptData[],
    profiles: DeptProfile[],
    summary: OverallRiskSummary
  ): string {
    const lines: string[] = [];

    lines.push('## 执行摘要');
    lines.push('');
    lines.push(`本报告基于 ${depts.length} 个科室的历史质控数据，对 ${summary.highRiskClauses.length} 个条款进行了预检分析。`);
    lines.push('');

    if (summary.highRiskDeptCount > 0) {
      lines.push(`**重点关注**: 现有 ${summary.highRiskDeptCount} 个高风险科室，建议优先安排整改。`);
    }

    if (summary.priorityAreas.length > 0) {
      lines.push(`**整改重点领域**: ${summary.priorityAreas.join('、')} 等环节需要加强管理。`);
    }

    lines.push('');
    lines.push('**声明**: 本报告仅供参考，实际评审结果以官方检查为准。');

    return lines.join('\n');
  }

  // ==================== 辅助方法 ====================

  /**
   * 计算风险等级
   */
  private calculateRiskLevel(score: number): RiskLevel {
    if (score >= RISK_THRESHOLDS.HIGH) return 'high';
    if (score >= RISK_THRESHOLDS.MEDIUM) return 'medium';
    return 'low';
  }

  /**
   * 获取风险等级标签
   */
  private getRiskLevelTag(level: RiskLevel): string {
    const tags: Record<RiskLevel, string> = {
      high: '🔴 高风险',
      medium: '🟡 中风险',
      low: '🟢 低风险',
    };
    return tags[level];
  }

  /**
   * 获取热力图标签
   */
  private getHeatmapTag(level: RiskLevel): string {
    const tags: Record<RiskLevel, string> = {
      high: '[高]',
      medium: '[中]',
      low: '[低]',
    };
    return tags[level];
  }

  /**
   * 获取优先级标签
   */
  private getPriorityLabel(priority: Priority): string {
    const labels: Record<Priority, string> = {
      P0: '🔴 P0 - 紧急整改',
      P1: '🟡 P1 - 重点整改',
      P2: '🟢 P2 - 常规整改',
    };
    return labels[priority];
  }
}

// ==================== 便捷函数 ====================

/**
 * 创建报告生成器实例
 */
export function createReportGen(outputDir?: string): ReportGen {
  return new ReportGen(outputDir);
}

// 导出单例
export const reportGen = new ReportGen();
