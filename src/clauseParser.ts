/**
 * 质控自动驾驶预检器 - 评审条款解析模块
 * Clause Parser Module for QC Autopilot Previewer
 */

import { readFile } from 'fs/promises';
import { Clause, ClauseCategory, DeptType } from './types.js';

/**
 * 评审条款解析器
 */
export class ClauseParser {
  /**
   * 解析评审标准文件（自动识别格式）
   */
  async parseStandardsFile(path: string): Promise<Clause[]> {
    const content = await readFile(path, 'utf-8');

    // 根据文件扩展名判断格式
    if (path.endsWith('.json')) {
      return this.parseJSONStandards(content);
    } else if (path.endsWith('.md')) {
      return this.parseMarkdownStandards(content);
    } else {
      // 尝试自动识别格式
      const trimmed = content.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        return this.parseJSONStandards(content);
      } else {
        return this.parseMarkdownStandards(content);
      }
    }
  }

  /**
   * 解析 Markdown 格式的评审标准
   *
   * 支持格式示例：
   * ## 1.1 制度管理 - 科室质量管理制度
   *
   * **条款编号**: MD-QC-001
   * **权重**: 10
   * **类别**: 制度管理
   * **检查方式**: 查阅资料
   * **适用科室**: 临床,医技,护理
   * **常见扣分点**:
   * - 制度文件缺失或不完整
   * - 未定期更新制度
   * - 执行记录缺失
   * **检查要点**:
   * 1. 检查制度文件的完整性
   * 2. 核对更新日期
   * 3. 抽查执行记录
   */
  parseMarkdownStandards(content: string): Clause[] {
    const clauses: Clause[] = [];
    const sections = this.splitByMainHeaders(content);

    for (const section of sections) {
      const clause = this.parseMarkdownSection(section);
      if (clause) {
        clauses.push(clause);
      }
    }

    return clauses;
  }

  /**
   * 解析 JSON 格式的评审标准
   *
   * 支持格式：
   * {
   *   "clauses": [
   *     {
   *       "code": "MD-QC-001",
   *       "name": "条款名称",
   *       "content": "条款内容",
   *       "category": "制度管理",
   *       "weight": 10,
   *       "commonDeductionPoints": ["扣分点1", "扣分点2"],
   *       "inspectionMethod": "查阅资料",
   *       "applicableDeptTypes": ["临床", "医技"]
   *     }
   *   ]
   * }
   */
  parseJSONStandards(content: string): Clause[] {
    try {
      const data = JSON.parse(content);

      // 支持多种 JSON 格式
      let clausesArray: any[] = [];

      if (Array.isArray(data)) {
        clausesArray = data;
      } else if (data.clauses && Array.isArray(data.clauses)) {
        clausesArray = data.clauses;
      } else if (data.items && Array.isArray(data.items)) {
        clausesArray = data.items;
      } else if (data.standards && Array.isArray(data.standards)) {
        clausesArray = data.standards;
      } else {
        throw new Error('未知的 JSON 格式');
      }

      return clausesArray.map((item, index) => this.normalizeClause(item, index));
    } catch (error) {
      throw new Error(`JSON 解析失败: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 按主标题分割 Markdown 内容
   */
  private splitByMainHeaders(content: string): string[] {
    // 按 ## 或 ### 标题分割（保留标题行）
    const sections: string[] = [];
    const lines = content.split('\n');
    let currentSection: string[] = [];
    let inCodeBlock = false;

    for (const line of lines) {
      // 跳过代码块标记
      if (line.startsWith('```')) {
        inCodeBlock = !inCodeBlock;
        currentSection.push(line);
        continue;
      }

      // 在代码块内直接保留
      if (inCodeBlock) {
        currentSection.push(line);
        continue;
      }

      // 检测主标题（## 或 ### 开头）
      if (line.startsWith('## ') || line.startsWith('### ')) {
        if (currentSection.length > 0) {
          sections.push(currentSection.join('\n'));
        }
        currentSection = [line];
      } else {
        currentSection.push(line);
      }
    }

    // 添加最后一部分
    if (currentSection.length > 0) {
      sections.push(currentSection.join('\n'));
    }

    return sections;
  }

  /**
   * 解析单个 Markdown 章节
   */
  private parseMarkdownSection(section: string): Clause | null {
    const lines = section.split('\n').filter(line => line.trim());

    if (lines.length === 0) {
      return null;
    }

    // 提取标题（第一条）
    const titleLine = lines[0];
    const titleMatch = titleLine.match(/^#{2,3}\s+(.+)/);
    if (!titleMatch) {
      return null;
    }

    const title = titleMatch[1].trim();
    const clause: Partial<Clause> = {
      name: title,
      commonDeductionPoints: [],
    };

    // 解析元数据
    for (const line of lines.slice(1)) {
      // 条款编号
      const codeMatch = line.match(/\*\*条款编号\*\*:\s*(.+)/i);
      if (codeMatch) {
        clause.code = codeMatch[1].trim();
        continue;
      }

      // 权重
      const weightMatch = line.match(/\*\*权重\*\*:\s*(\d+)/i);
      if (weightMatch) {
        clause.weight = parseInt(weightMatch[1], 10);
        continue;
      }

      // 类别
      const categoryMatch = line.match(/\*\*类别\*\*:\s*(.+)/i);
      if (categoryMatch) {
        clause.category = this.normalizeCategory(categoryMatch[1].trim());
        continue;
      }

      // 检查方式
      const methodMatch = line.match(/\*\*检查方式\*\*:\s*(.+)/i);
      if (methodMatch) {
        clause.inspectionMethod = this.normalizeInspectionMethod(methodMatch[1].trim());
        continue;
      }

      // 适用科室
      const deptMatch = line.match(/\*\*适用科室\*\*:\s*(.+)/i);
      if (deptMatch) {
        clause.applicableDeptTypes = this.parseDeptTypes(deptMatch[1].trim());
        continue;
      }

      // 法规依据
      const legalMatch = line.match(/\*\*法规依据\*\*:\s*(.+)/i);
      if (legalMatch) {
        clause.legalBasis = legalMatch[1].trim();
        continue;
      }

      // 条款编号（备选格式）
      const codeAltMatch = line.match(/\*\*编号\*\*:\s*(.+)/i);
      if (codeAltMatch && !clause.code) {
        clause.code = codeAltMatch[1].trim();
        continue;
      }

      // 常见扣分点（列表格式）
      const deductionMatch = line.match(/^-\s+(.+)/);
      if (deductionMatch && line.includes('扣分')) {
        clause.commonDeductionPoints!.push(deductionMatch[1].trim());
        continue;
      }

      // 检查要点（列表格式）
      const checkpointMatch = line.match(/^\d+\.\s+(.+)/);
      if (checkpointMatch && line.includes('要点')) {
        // 这是检查要点，添加到内容或备注
        if (!clause.remark) {
          clause.remark = '';
        }
        clause.remark += `${checkpointMatch[1].trim()}; `;
        continue;
      }
    }

    // 生成唯一 ID
    if (!clause.code) {
      clause.code = this.generateClauseCode(title);
    }
    clause.id = this.generateClauseId(clause.code);

    // 提取内容描述（标题后的前几行非列表内容）
    const contentLines: string[] = [];
    let foundMetadata = false;
    for (const line of lines.slice(1)) {
      // 遇到第一个元数据字段后开始收集内容
      if (line.startsWith('**') && line.includes(':**')) {
        foundMetadata = true;
        continue;
      }
      // 遇到列表项停止收集内容
      if (line.startsWith('- ') || line.match(/^\d+\.\s+/)) {
        continue;
      }
      // 收集有意义的文本行
      if (foundMetadata && line.trim() && !line.startsWith('```')) {
        contentLines.push(line.trim());
      }
    }
    clause.content = contentLines.slice(0, 3).join(' ') || title;

    // 默认值
    if (!clause.category) {
      clause.category = '制度管理';
    }
    if (!clause.weight) {
      clause.weight = 5;
    }
    if (!clause.inspectionMethod) {
      clause.inspectionMethod = '综合判断';
    }
    if (!clause.applicableDeptTypes) {
      clause.applicableDeptTypes = ['临床', '医技', '护理', '行政', '后勤'];
    }
    if (!clause.remark) {
      clause.remark = '';
    }

    return clause as Clause;
  }

  /**
   * 标准化条款对象（用于 JSON 解析）
   */
  private normalizeClause(item: any, index: number): Clause {
    const code = item.code || item.id || item.clauseId || `CLAUSE-${String(index + 1).padStart(3, '0')}`;

    return {
      id: this.generateClauseId(code),
      code: code,
      name: item.name || item.title || `条款 ${code}`,
      content: item.content || item.description || item.detail || '',
      category: this.normalizeCategory(item.category || '制度管理'),
      weight: typeof item.weight === 'number' ? item.weight : 5,
      commonDeductionPoints: this.normalizeArray(item.commonDeductionPoints || item.deductionPoints || []),
      inspectionMethod: this.normalizeInspectionMethod(item.inspectionMethod || item.method || '综合判断'),
      applicableDeptTypes: this.normalizeDeptTypes(item.applicableDeptTypes || item.deptTypes || item.applicableDepts),
      legalBasis: item.legalBasis || item.reference || '',
      remark: item.remark || item.note || '',
    };
  }

  /**
   * 标准化类别
   */
  private normalizeCategory(category: string): ClauseCategory {
    const categoryMap: Record<string, ClauseCategory> = {
      '制度管理': '制度管理',
      '流程规范': '流程规范',
      '质量控制': '质量控制',
      '安全防护': '安全防护',
      '安全': '安全防护',
      '文件管理': '文件管理',
      '文件': '文件管理',
      '人员培训': '人员培训',
      '培训': '人员培训',
      '设备管理': '设备管理',
      '设备': '设备管理',
      '信息管理': '信息管理',
      '信息': '信息管理',
    };

    return categoryMap[category] || '制度管理';
  }

  /**
   * 标准化检查方式
   */
  private normalizeInspectionMethod(method: string) {
    const methodMap: Record<string, Clause['inspectionMethod']> = {
      '查阅资料': '查阅资料',
      '现场检查': '现场检查',
      '访谈': '访谈',
      '数据提取': '数据提取',
      '综合判断': '综合判断',
      'document': '查阅资料',
      '现场': '现场检查',
      'interview': '访谈',
      'data': '数据提取',
    };

    return methodMap[method] || '综合判断';
  }

  /**
   * 标准化科室类型数组
   */
  private normalizeDeptTypes(deptTypes: any): DeptType[] {
    if (!deptTypes) {
      return ['临床', '医技', '护理', '行政', '后勤'];
    }

    if (typeof deptTypes === 'string') {
      return this.parseDeptTypes(deptTypes);
    }

    if (Array.isArray(deptTypes)) {
      return deptTypes.map(d => this.normalizeDeptType(d));
    }

    return ['临床', '医技', '护理', '行政', '后勤'];
  }

  /**
   * 解析科室类型字符串
   */
  private parseDeptTypes(str: string): DeptType[] {
    const deptTypeMap: Record<string, DeptType> = {
      '临床': '临床',
      '内科': '临床',
      '外科': '临床',
      '妇产科': '临床',
      '儿科': '临床',
      '急诊': '临床',
      '医技': '医技',
      '检验': '医技',
      '影像': '医技',
      '超声': '医技',
      '心电图': '医技',
      '护理': '护理',
      '行政': '行政',
      '后勤': '后勤',
    };

    // 分割并标准化
    const types = str.split(/[,，、]/).map(s => s.trim()).filter(s => s);
    const normalized: DeptType[] = [];

    for (const t of types) {
      const normalizedType = deptTypeMap[t];
      if (normalizedType && !normalized.includes(normalizedType)) {
        normalized.push(normalizedType);
      }
    }

    return normalized.length > 0 ? normalized : ['临床', '医技', '护理', '行政', '后勤'];
  }

  /**
   * 标准化单个科室类型
   */
  private normalizeDeptType(deptType: any): DeptType {
    if (typeof deptType === 'string') {
      const map: Record<string, DeptType> = {
        '临床': '临床', '内科': '临床', '外科': '临床',
        '医技': '医技', '检验': '医技', '影像': '医技',
        '护理': '护理', '行政': '行政', '后勤': '后勤',
      };
      return map[deptType] || '临床';
    }
    return '临床';
  }

  /**
   * 标准化数组
   */
  private normalizeArray(arr: any): string[] {
    if (!arr) return [];
    if (Array.isArray(arr)) {
      return arr.map(item => String(item).trim()).filter(item => item);
    }
    if (typeof arr === 'string') {
      return arr.split(/[,，、\n]/).map(s => s.trim()).filter(s => s);
    }
    return [];
  }

  /**
   * 生成条款 ID
   */
  private generateClauseId(code: string): string {
    return `clause-${code.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
  }

  /**
   * 从标题生成条款编号
   */
  private generateClauseCode(title: string): string {
    // 尝试提取数字编号
    const numMatch = title.match(/(\d+(?:\.\d+)*)/);
    if (numMatch) {
      return `QC-${numMatch[1].replace(/\./g, '').padStart(4, '0')}`;
    }

    // 从标题生成
    const prefix = title.substring(0, 2).toUpperCase();
    const hash = title.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return `QC-${prefix}${String(hash).slice(-4)}`;
  }

  /**
   * 提取常见扣分模式
   * 从条款内容中分析可能的扣分模式
   */
  extractDeductionPatterns(clause: Clause): string[] {
    const patterns: string[] = [];
    const content = clause.content.toLowerCase();
    const name = clause.name.toLowerCase();

    // 制度完整性
    if (content.includes('完整') || content.includes('缺失')) {
      patterns.push('制度文件不完整或缺失');
    }

    // 更新时效性
    if (content.includes('更新') || content.includes('修订') || content.includes('过期')) {
      patterns.push('制度未按时更新或已过期');
    }

    // 执行记录
    if (content.includes('记录') || content.includes('台账')) {
      patterns.push('执行记录不完整或缺失');
    }

    // 培训相关
    if (name.includes('培训') || content.includes('培训')) {
      patterns.push('培训记录缺失或培训效果不达标');
    }

    // 设备管理
    if (name.includes('设备') || content.includes('设备')) {
      patterns.push('设备维护记录缺失或设备故障未及时处理');
    }

    // 安全相关
    if (name.includes('安全') || content.includes('安全')) {
      patterns.push('安全隐患未及时发现或整改');
    }

    // 人员资质
    if (content.includes('资质') || content.includes('持证')) {
      patterns.push('人员资质不符合要求');
    }

    // 文件管理
    if (name.includes('文件') || content.includes('档案')) {
      patterns.push('文件档案管理不规范');
    }

    // 去重
    return [...new Set(patterns)];
  }

  /**
   * 提取检查要点
   * 从条款内容中提取具体的检查点
   */
  extractCheckpoints(clause: Clause): string[] {
    const checkpoints: string[] = [];

    // 从 commonDeductionPoints 直接提取
    for (const point of clause.commonDeductionPoints) {
      checkpoints.push(point);
    }

    // 从内容中查找数字编号的要点
    const contentLines = clause.content.split(/[。；\n]/);
    for (const line of contentLines) {
      // 匹配 "1. xxx" 或 "（1）xxx" 格式
      const numMatch = line.match(/(?:\d+\.|（\d+）)\s*(.+)/);
      if (numMatch && numMatch[1].length > 5) {
        checkpoints.push(numMatch[1].trim());
      }
    }

    // 去重
    return [...new Set(checkpoints)];
  }
}

// 导出单例
export const clauseParser = new ClauseParser();

// 导出便捷函数
export async function parseStandardsFile(path: string): Promise<Clause[]> {
  return clauseParser.parseStandardsFile(path);
}

export function parseMarkdownStandards(content: string): Clause[] {
  return clauseParser.parseMarkdownStandards(content);
}

export function parseJSONStandards(content: string): Clause[] {
  return clauseParser.parseJSONStandards(content);
}