/**
 * 质控自动驾驶预检器 - CLI 入口
 * QC Autopilot Previewer - CLI Entry Point
 */

import { Command } from 'commander';
import ora from 'ora';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';

import { parseDeptCSV, parseQCRecordsCSV } from './dataParser.js';
import { parseStandardsFile } from './clauseParser.js';
import { deptProfiler } from './deptProfiler.js';
import { autopilotEngine } from './autopilotEngine.js';
import { remediationGenerator } from './remediationGenerator.js';
import { createReportGen } from './reportGen.js';
import { loadConfig } from './llmClient.js';
import type { CLIArgs, DeptData, QCRecord, Clause, DeptProfile, AuditResult, Remediation } from './types.js';

// 获取当前文件所在目录
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 版本号
const VERSION = '1.0.0';

/**
 * 解析命令行参数
 */
function parseArgs(argv: string[]): CLIArgs {
  const program = new Command();

  program
    .name('qc-autopilot')
    .description('质控自动驾驶预检器 - 模拟飞行检查官，预判科室质控风险，生成主动整改建议清单')
    .version(VERSION)
    .requiredOption('-d, --dept-data <path>', '科室数据文件路径 (CSV格式)')
    .requiredOption('-r, --qc-records <path>', '质控记录文件路径 (CSV格式)')
    .requiredOption('-s, --standards <path>', '评审标准文件路径 (Markdown或JSON格式)')
    .option('-o, --output <dir>', '输出目录', 'output')
    .option('--api-key <key>', 'LLM API密钥 (或设置 LLM_API_KEY 环境变量)')
    .option('--model <model>', 'LLM模型名称', 'claude-3-5-sonnet-20241022')
    .option('--base-url <url>', 'LLM API Base URL', 'https://api.anthropic.com')
    .option('--dry-run', '干运行模式 (不调用真实API，使用模拟数据)', false)
    .option('-v, --verbose', '详细输出模式', false)
    .option('--max-concurrent <number>', '最大并发数', '3');

  program.parse(argv);

  const options = program.opts();

  return {
    deptData: options.deptData,
    qcRecords: options.qcRecords,
    standards: options.standards,
    output: options.output,
    apiKey: options.apiKey,
    model: options.model,
    baseUrl: options.baseUrl,
    dryRun: options.dryRun,
    verbose: options.verbose,
  };
}

/**
 * 验证命令行参数
 */
function validateArgs(args: CLIArgs): { valid: boolean; error?: string } {
  // 检查文件是否存在
  if (!existsSync(args.deptData)) {
    return { valid: false, error: `科室数据文件不存在: ${args.deptData}` };
  }

  if (!existsSync(args.qcRecords)) {
    return { valid: false, error: `质控记录文件不存在: ${args.qcRecords}` };
  }

  if (!existsSync(args.standards)) {
    return { valid: false, error: `评审标准文件不存在: ${args.standards}` };
  }

  // 检查 API key (如果不是 dry-run 模式)
  if (!args.dryRun) {
    const apiKey = args.apiKey || process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return {
        valid: false,
        error: 'LLM API密钥未设置。请通过 --api-key 参数或 LLM_API_KEY 环境变量设置。',
      };
    }
  }

  return { valid: true };
}

/**
 * 打印欢迎信息
 */
function printWelcome(): void {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║         质控自动驾驶预检器 v${VERSION}                        ║
║    QC Autopilot Previewer - 飞行检查官模拟系统            ║
╚═══════════════════════════════════════════════════════════╝
  `);
}

/**
 * 主流程编排
 */
async function main(argv: string[]): Promise<void> {
  let spinner: ReturnType<typeof ora> | null = null;

  try {
    // 打印欢迎信息
    printWelcome();

    // 解析命令行参数
    const args = parseArgs(argv);

    // 验证参数
    const validation = validateArgs(args);
    if (!validation.valid) {
      console.error(`\n❌ 参数验证失败: ${validation.error}\n`);
      process.exit(1);
    }

    // 设置环境变量
    if (args.apiKey) {
      process.env.LLM_API_KEY = args.apiKey;
    }
    if (args.model) {
      process.env.LLM_MODEL = args.model;
    }
    if (args.baseUrl) {
      process.env.LLM_BASE_URL = args.baseUrl;
    }

    // Dry-run 模式提示
    if (args.dryRun) {
      console.log('⚠️  运行在 dry-run 模式 (不调用真实API)\n');
      // 启用 mock 模式
      autopilotEngine.setMockMode(true);
      remediationGenerator.setMockMode(true);
    }

    // Step 1: 加载数据
    spinner = ora('📂 加载科室数据...').start();

    const deptResult = await parseDeptCSV(resolve(args.deptData));
    if (!deptResult.success || !deptResult.data) {
      spinner.fail(`加载科室数据失败: ${deptResult.error}`);
      process.exit(1);
    }
    spinner.succeed(`已加载 ${deptResult.data.length} 条科室数据`);

    // Step 2: 加载质控记录
    spinner = ora('📂 加载质控记录...').start();

    const qcResult = await parseQCRecordsCSV(resolve(args.qcRecords));
    if (!qcResult.success || !qcResult.data) {
      spinner.fail(`加载质控记录失败: ${qcResult.error}`);
      process.exit(1);
    }
    spinner.succeed(`已加载 ${qcResult.data.length} 条质控记录`);

    // Step 3: 加载评审标准
    spinner = ora('📂 加载评审标准...').start();

    let clauses: Clause[];
    try {
      clauses = await parseStandardsFile(resolve(args.standards));
    } catch (error) {
      spinner.fail(`加载评审标准失败: ${error instanceof Error ? error.message : '未知错误'}`);
      process.exit(1);
    }
    spinner.succeed(`已加载 ${clauses.length} 条评审条款`);

    // Step 4: 构建科室画像
    spinner = ora('🏗️  构建科室画像...').start();

    const profiles: DeptProfile[] = [];
    for (const dept of deptResult.data!) {
      const profile = deptProfiler.buildProfile(dept, qcResult.data!);
      profiles.push(profile);
    }
    spinner.succeed(`已完成 ${profiles.length} 个科室的画像构建`);

    // Step 5: 批量审查 (飞行检查)
    console.log('\n🔍 开始飞行检查...\n');

    const allResults: Map<string, AuditResult[]> = new Map();
    let totalAudits = 0;

    for (const dept of deptResult.data!) {
      const profile = profiles.find(p => p.deptCode === dept.deptCode);
      if (!profile) continue;

      spinner = ora(`  检查 ${dept.deptName}...`).start();

      // 筛选适用于该科室的条款
      const applicableClauses = clauses.filter(clause =>
        clause.applicableDeptTypes.includes(dept.deptType)
      );

      // 批量审查
      const results = await autopilotEngine.batchAudit(
        applicableClauses,
        dept,
        profile,
        parseInt(args.maxConcurrent || '3', 10)
      );

      allResults.set(dept.deptCode, results);
      totalAudits += results.length;
      spinner.succeed(`${dept.deptName}: 完成 ${results.length} 项审查`);
    }

    console.log(`\n✅ 审查完成: 共 ${totalAudits} 项审查结果\n`);

    // Step 6: 生成整改建议
    spinner = ora('📝 生成整改建议...').start();

    const allRemediations: Remediation[] = [];
    for (const [deptCode, results] of allResults) {
      const profile = profiles.find(p => p.deptCode === deptCode);
      if (!profile) continue;

      const remediations = await remediationGenerator.generateBulkRemediations(
        results,
        clauses,
        [profile]
      );
      allRemediations.push(...remediations);
    }

    // 按优先级排序
    const sortedRemediations = remediationGenerator.prioritizeRemediations(allRemediations);
    spinner.succeed(`已生成 ${sortedRemediations.length} 条整改建议`);

    // Step 7: 生成报告
    spinner = ora('📄 生成报告...').start();

    const reportGen = createReportGen(resolve(args.output));

    // 生成汇总报告
    const summarySection = reportGen.generateSummarySection(deptResult.data!, allResults);

    // 生成各科室报告
    const deptReportContents: Array<{ deptName: string; content: string }> = [];
    for (const dept of deptResult.data!) {
      const profile = profiles.find(p => p.deptCode === dept.deptCode);
      const results = allResults.get(dept.deptCode) || [];
      const remediations = sortedRemediations.filter(r => r.deptCode === dept.deptCode);

      if (profile) {
        const content = reportGen.generateDeptReport(dept, profile, results, remediations, clauses);
        deptReportContents.push({ deptName: dept.deptName, content });
      }
    }

    // 保存汇总报告
    const summaryFilename = `summary-report-${Date.now()}.md`;
    await reportGen.saveReport(summarySection, summaryFilename);

    // 保存各科室报告
    for (const { deptName, content } of deptReportContents) {
      const safeName = deptName.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
      const filename = `${safeName}-report-${Date.now()}.md`;
      await reportGen.saveReport(content, filename);
    }

    spinner.succeed('报告已保存');

    // 输出汇总信息
    const highRiskDepts = profiles.filter(p => p.riskLevel === 'high').length;
    const mediumRiskDepts = profiles.filter(p => p.riskLevel === 'medium').length;
    const lowRiskDepts = profiles.filter(p => p.riskLevel === 'low').length;
    const p0Count = sortedRemediations.filter(r => r.priority === 'P0').length;
    const p1Count = sortedRemediations.filter(r => r.priority === 'P1').length;
    const p2Count = sortedRemediations.filter(r => r.priority === 'P2').length;

    console.log(`
╔═══════════════════════════════════════════════════════════╗
║                      预检结果汇总                           ║
╠═══════════════════════════════════════════════════════════╣
║  科室风险分布:                                             ║
║    🔴 高风险: ${String(highRiskDepts).padEnd(4)} 个                               ║
║    🟡 中风险: ${String(mediumRiskDepts).padEnd(4)} 个                               ║
║    🟢 低风险: ${String(lowRiskDepts).padEnd(4)} 个                               ║
║                                                           ║
║  整改建议统计:                                             ║
║    🔴 P0 紧急: ${String(p0Count).padEnd(4)} 条                               ║
║    🟡 P1 重点: ${String(p1Count).padEnd(4)} 条                               ║
║    🟢 P2 常规: ${String(p2Count).padEnd(4)} 条                               ║
╚═══════════════════════════════════════════════════════════╝

📁 报告已保存至: ${args.output}/
✨ 预检完成!
    `);

    process.exit(0);
  } catch (error) {
    if (spinner) {
      spinner.fail();
    }

    console.error('\n❌ 发生错误:');
    console.error(error instanceof Error ? error.message : '未知错误');

    if (argv.includes('--verbose') || argv.includes('-v')) {
      console.error('\n详细错误信息:');
      console.error(error);
    }

    process.exit(1);
  }
}

// 导出主函数供测试使用
export { main, parseArgs, validateArgs };

// 如果是直接运行，则执行主函数
main(process.argv).catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
