/**
 * LLM API 封装层
 * LLM API Wrapper for Claude API compatible interfaces
 */

import {
  LLMConfig,
  APIError,
  APICallStats,
  APICallRecord,
  RequestQueueConfig,
  RequestQueueState
} from './types.js';

// ==================== 常量 ====================

/** 默认请求超时（毫秒） */
const DEFAULT_TIMEOUT_MS = 60000;

/** 默认初始重试延迟（毫秒） */
const DEFAULT_RETRY_DELAY_MS = 1000;

// ==================== 配置加载 ====================

/**
 * 默认配置
 */
const DEFAULT_CONFIG: Partial<LLMConfig> = {
  baseUrl: 'https://api.anthropic.com',
  model: 'claude-3-5-sonnet-20241022',
  temperature: 0.7,
  maxTokens: 4096,
};

/**
 * 默认请求队列配置
 */
const DEFAULT_QUEUE_CONFIG: RequestQueueConfig = {
  maxConcurrent: 3,
  requestsPerSecond: 10,
  requestIntervalMs: 100,
  maxRetries: 3,
  timeoutMs: DEFAULT_TIMEOUT_MS,
  initialRetryDelayMs: DEFAULT_RETRY_DELAY_MS,
};

/**
 * 从环境变量加载 LLM 配置
 * @param skipKeyValidation 如果为 true，则不验证 API Key 是否存在（用于 mock 模式）
 */
export function loadConfig(skipKeyValidation: boolean = false): LLMConfig {
  const apiKey = process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY || '';

  if (!skipKeyValidation && !apiKey) {
    console.warn('Warning: LLM_API_KEY environment variable is not set');
  }

  return {
    apiKey: apiKey || 'dummy-key-for-mock-mode',
    baseUrl: process.env.LLM_BASE_URL || DEFAULT_CONFIG.baseUrl!,
    model: process.env.LLM_MODEL || DEFAULT_CONFIG.model!,
    temperature: parseFloat(process.env.LLM_TEMPERATURE || String(DEFAULT_CONFIG.temperature!)),
    maxTokens: parseInt(process.env.LLM_MAX_TOKENS || String(DEFAULT_CONFIG.maxTokens!), 10),
  };
}

// ==================== 错误处理 ====================

/**
 * 创建 API 错误对象
 */
function createAPIError(
  code: string,
  message: string,
  statusCode?: number,
  originalError?: Error
): APIError {
  return {
    code,
    message,
    statusCode,
    originalError,
  };
}

/**
 * 判断是否为速率限制错误 (429)
 */
function isRateLimitError(statusCode: number): boolean {
  return statusCode === 429;
}

/**
 * 判断是否为服务器错误 (5xx)
 */
function isServerError(statusCode: number): boolean {
  return statusCode >= 500 && statusCode < 600;
}

/**
 * 判断是否为超时错误
 */
function isTimeoutError(error: Error): boolean {
  return error.name === 'AbortError' || error.message.includes('timeout');
}

/**
 * 创建超时错误
 */
function createTimeoutError(message: string): APIError {
  return {
    code: 'TIMEOUT',
    message,
  };
}

// ==================== LLM API 调用 ====================

/**
 * 调用 LLM API (通用方法)
 */
export async function callLLM(
  prompt: string,
  systemPrompt?: string,
  config?: Partial<LLMConfig>,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<string> {
  const fullConfig = config ? { ...loadConfig(), ...config } : loadConfig();

  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) {
    messages.push({ role: 'user', content: systemPrompt + '\n\n' + prompt });
  } else {
    messages.push({ role: 'user', content: prompt });
  }

  const requestBody: Record<string, unknown> = {
    model: fullConfig.model,
    messages,
    temperature: fullConfig.temperature,
    max_tokens: fullConfig.maxTokens,
  };

  // 如果使用 Anthropic API
  if (fullConfig.baseUrl.includes('anthropic.com')) {
    return callAnthropicAPI(requestBody, fullConfig, timeoutMs);
  }

  // OpenAI 兼容 API
  return callOpenAICompatibleAPI(requestBody, fullConfig, timeoutMs);
}

/**
 * 调用 Anthropic API (Claude)
 */
async function callAnthropicAPI(
  requestBody: Record<string, unknown>,
  config: LLMConfig,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<string> {
  const url = `${config.baseUrl}/v1/messages`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': config.apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  };

  // Anthropic uses a different request format
  const anthropicRequest = {
    model: requestBody.model,
    messages: requestBody.messages,
    temperature: requestBody.temperature,
    max_tokens: requestBody.max_tokens,
  };

  // 创建 AbortController 用于超时控制
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(anthropicRequest),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text();
      const statusCode = response.status;

      if (isRateLimitError(statusCode)) {
        throw createAPIError(
          'RATE_LIMIT',
          `API rate limit exceeded: ${errorBody}`,
          statusCode
        );
      }

      throw createAPIError(
        'API_ERROR',
        `Anthropic API error (${statusCode}): ${errorBody}`,
        statusCode
      );
    }

    const data = await response.json() as { content?: Array<{ text?: string }> };

    if (!data.content || !data.content[0] || !data.content[0].text) {
      throw createAPIError('INVALID_RESPONSE', 'Invalid response from Anthropic API');
    }

    return data.content[0].text;
  } catch (error) {
    clearTimeout(timeoutId);
    if (isTimeoutError(error as Error)) {
      throw createTimeoutError(`Anthropic API request timeout after ${timeoutMs}ms`);
    }
    throw error;
  }
}

/**
 * 调用 OpenAI 兼容 API
 */
async function callOpenAICompatibleAPI(
  requestBody: Record<string, unknown>,
  config: LLMConfig,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<string> {
  const url = `${config.baseUrl}/v1/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${config.apiKey}`,
  };

  // Convert messages format for OpenAI
  const openAIRequest = {
    model: requestBody.model,
    messages: requestBody.messages,
    temperature: requestBody.temperature,
    max_tokens: requestBody.max_tokens,
  };

  // 创建 AbortController 用于超时控制
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(openAIRequest),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text();
      const statusCode = response.status;

      if (isRateLimitError(statusCode)) {
        throw createAPIError(
          'RATE_LIMIT',
          `API rate limit exceeded: ${errorBody}`,
          statusCode
        );
      }

      throw createAPIError(
        'API_ERROR',
        `API error (${statusCode}): ${errorBody}`,
        statusCode
      );
    }

    const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };

    if (!data.choices || !data.choices[0] || !data.choices[0].message || !data.choices[0].message.content) {
      throw createAPIError('INVALID_RESPONSE', 'Invalid response from API');
    }

    return data.choices[0].message.content;
  } catch (error) {
    clearTimeout(timeoutId);
    if (isTimeoutError(error as Error)) {
      throw createTimeoutError(`API request timeout after ${timeoutMs}ms`);
    }
    throw error;
  }
}

// ==================== 带角色的 LLM 调用 ====================

/**
 * 带角色的 LLM 调用
 */
export async function generateWithRole(
  systemPrompt: string,
  userPrompt: string,
  config?: Partial<LLMConfig>
): Promise<string> {
  return callLLM(userPrompt, systemPrompt, config);
}

// ==================== 重试机制 ====================

/**
 * 带指数退避的重试机制
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  initialDelayMs: number = 1000
): Promise<T> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;

      // 检查是否是速率限制错误
      if (attempt < maxRetries) {
        const apiError = error as APIError;

        if (isRateLimitError(apiError.statusCode || 0)) {
          // 指数退避: 1s, 2s, 4s, 8s...
          const delayMs = initialDelayMs * Math.pow(2, attempt);
          console.error(`Rate limit hit, retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})`);
          await sleep(delayMs);
          continue;
        }

        // 服务器错误也重试
        if (isServerError(apiError.statusCode || 0)) {
          const delayMs = initialDelayMs * Math.pow(2, attempt);
          console.error(`Server error ${apiError.statusCode}, retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})`);
          await sleep(delayMs);
          continue;
        }

        // 超时错误也重试
        if (apiError.code === 'TIMEOUT') {
          const delayMs = initialDelayMs * Math.pow(2, attempt);
          console.error(`Request timeout, retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})`);
          await sleep(delayMs);
          continue;
        }

        // 其他错误不重试
        throw error;
      }
    }
  }

  throw lastError;
}

/**
 * 睡眠工具函数
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// ==================== LLM 客户端类 ====================

/**
 * LLM 客户端类
 */
export class LLMClient {
  private config: LLMConfig;
  private cache: Map<string, { result: string; timestamp: number }> = new Map();
  private cacheTimeoutMs: number = 3600000; // 1小时缓存
  private mockMode: boolean = false;

  // API 调用统计
  private callStats: APICallStats = {
    totalCalls: 0,
    successCount: 0,
    failureCount: 0,
    timeoutCount: 0,
    totalDurationMs: 0,
    averageDurationMs: 0,
    rateLimitCount: 0,
    lastCallTime: 0,
  };

  // API 调用记录
  private callRecords: APICallRecord[] = [];

  // 请求队列状态
  private queueState: RequestQueueState = {
    running: 0,
    queued: 0,
    paused: false,
  };

  constructor(config?: Partial<LLMConfig>, mockMode: boolean = false) {
    // 如果是 mock 模式，传入 skipKeyValidation=true 避免验证 API Key
    const baseConfig = mockMode
      ? loadConfig(true)
      : loadConfig();
    this.config = config ? { ...baseConfig, ...config } : baseConfig;
    this.mockMode = mockMode;
  }

  /**
   * 重新加载配置
   */
  reloadConfig(): void {
    this.config = loadConfig();
  }

  /**
   * 设置缓存超时时间
   */
  setCacheTimeout(timeoutMs: number): void {
    this.cacheTimeoutMs = timeoutMs;
  }

  /**
   * 清空缓存
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * 获取 API 调用统计
   */
  getStats(): APICallStats {
    return { ...this.callStats };
  }

  /**
   * 获取 API 调用记录（最近 N 条）
   */
  getCallRecords(limit: number = 100): APICallRecord[] {
    return this.callRecords.slice(-limit);
  }

  /**
   * 获取队列状态
   */
  getQueueState(): RequestQueueState {
    return { ...this.queueState };
  }

  /**
   * 重置统计
   */
  resetStats(): void {
    this.callStats = {
      totalCalls: 0,
      successCount: 0,
      failureCount: 0,
      timeoutCount: 0,
      totalDurationMs: 0,
      averageDurationMs: 0,
      rateLimitCount: 0,
      lastCallTime: 0,
    };
    this.callRecords = [];
  }

  /**
   * 设置 Mock 模式
   */
  setMockMode(enabled: boolean): void {
    this.mockMode = enabled;
  }

  /**
   * 获取 Mock 模式状态
   */
  isMockMode(): boolean {
    return this.mockMode;
  }

  /**
   * 记录 API 调用
   */
  private recordCall(record: APICallRecord): void {
    this.callStats.totalCalls++;
    this.callStats.lastCallTime = record.timestamp;

    if (record.success) {
      this.callStats.successCount++;
    } else {
      this.callStats.failureCount++;
      if (record.errorType === 'timeout') {
        this.callStats.timeoutCount++;
      } else if (record.errorType === 'rate_limit') {
        this.callStats.rateLimitCount++;
      }
    }

    this.callStats.totalDurationMs += record.durationMs;
    this.callStats.averageDurationMs =
      this.callStats.totalDurationMs / this.callStats.totalCalls;

    this.callRecords.push(record);

    // 保持记录数量在合理范围
    if (this.callRecords.length > 1000) {
      this.callRecords = this.callRecords.slice(-500);
    }
  }

  /**
   * 调用 LLM
   */
  async call(prompt: string, systemPrompt?: string): Promise<string> {
    // Mock 模式：直接返回模拟响应
    if (this.mockMode) {
      const startTime = Date.now();
      const mockResult = mockLLMResponse(prompt);
      const durationMs = Date.now() - startTime;

      this.recordCall({
        timestamp: startTime,
        durationMs,
        success: true,
      });

      return mockResult;
    }

    const cacheKey = this.getCacheKey(prompt, systemPrompt);
    const cached = this.getCachedResult(cacheKey);

    if (cached) {
      return cached;
    }

    const startTime = Date.now();
    try {
      const result = await callLLM(prompt, systemPrompt, this.config);
      const durationMs = Date.now() - startTime;

      this.recordCall({
        timestamp: startTime,
        durationMs,
        success: true,
      });

      this.setCachedResult(cacheKey, result);
      return result;
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const apiError = error as APIError;

      let errorType: APICallRecord['errorType'] = 'unknown';
      if (apiError.code === 'TIMEOUT') {
        errorType = 'timeout';
      } else if (isRateLimitError(apiError.statusCode || 0)) {
        errorType = 'rate_limit';
      } else if (isServerError(apiError.statusCode || 0)) {
        errorType = 'server_error';
      } else {
        errorType = 'api_error';
      }

      this.recordCall({
        timestamp: startTime,
        durationMs,
        success: false,
        errorType,
        statusCode: apiError.statusCode,
      });

      throw error;
    }
  }

  /**
   * 带角色调用
   */
  async generateWithRole(systemPrompt: string, userPrompt: string): Promise<string> {
    // Mock 模式：直接返回模拟响应
    if (this.mockMode) {
      const startTime = Date.now();
      const mockResult = mockLLMResponse(userPrompt);
      const durationMs = Date.now() - startTime;

      this.recordCall({
        timestamp: startTime,
        durationMs,
        success: true,
      });

      return mockResult;
    }

    const cacheKey = this.getCacheKey(userPrompt, systemPrompt);
    const cached = this.getCachedResult(cacheKey);

    if (cached) {
      return cached;
    }

    const startTime = Date.now();
    try {
      const result = await generateWithRole(systemPrompt, userPrompt, this.config);
      const durationMs = Date.now() - startTime;

      this.recordCall({
        timestamp: startTime,
        durationMs,
        success: true,
      });

      this.setCachedResult(cacheKey, result);
      return result;
    } catch (error) {
      const durationMs = Date.now() - startTime;
      const apiError = error as APIError;

      let errorType: APICallRecord['errorType'] = 'unknown';
      if (apiError.code === 'TIMEOUT') {
        errorType = 'timeout';
      } else if (isRateLimitError(apiError.statusCode || 0)) {
        errorType = 'rate_limit';
      } else if (isServerError(apiError.statusCode || 0)) {
        errorType = 'server_error';
      } else {
        errorType = 'api_error';
      }

      this.recordCall({
        timestamp: startTime,
        durationMs,
        success: false,
        errorType,
        statusCode: apiError.statusCode,
      });

      throw error;
    }
  }

  /**
   * 带重试的调用
   */
  async callWithRetry(
    prompt: string,
    systemPrompt?: string,
    maxRetries: number = 3
  ): Promise<string> {
    return retryWithBackoff(
      () => this.call(prompt, systemPrompt),
      maxRetries
    );
  }

  /**
   * 批量调用 (带并发控制)
   */
  async batchCall(
    prompts: Array<{ prompt: string; systemPrompt?: string }>,
    maxConcurrent: number = 3
  ): Promise<string[]> {
    const results: string[] = [];
    const queue = [...prompts];
    const running: Promise<void>[] = [];

    this.queueState = {
      running: 0,
      queued: queue.length,
      paused: false,
    };

    while (queue.length > 0 || running.length > 0) {
      // 启动新的请求直到达到并发限制
      while (running.length < maxConcurrent && queue.length > 0) {
        const item = queue.shift()!;
        this.queueState.queued = queue.length;
        this.queueState.running = running.length + 1;

        const promise = this.call(item.prompt, item.systemPrompt)
          .then(result => {
            results.push(result);
          })
          .finally(() => {
            const index = running.indexOf(promise);
            if (index > -1) {
              running.splice(index, 1);
            }
            this.queueState.running = running.length;
          });
        running.push(promise);
      }

      // 等待任意一个请求完成
      if (running.length > 0) {
        await Promise.race(running);
      }
    }

    this.queueState.running = 0;
    this.queueState.queued = 0;

    return results;
  }

  /**
   * 生成缓存键
   */
  private getCacheKey(prompt: string, systemPrompt?: string): string {
    return `${systemPrompt || ''}|${prompt}`;
  }

  /**
   * 获取缓存结果
   */
  private getCachedResult(key: string): string | undefined {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeoutMs) {
      return cached.result;
    }
    this.cache.delete(key);
    return undefined;
  }

  /**
   * 设置缓存结果
   */
  private setCachedResult(key: string, result: string): void {
    this.cache.set(key, { result, timestamp: Date.now() });
  }

  /**
   * 打印统计摘要
   */
  printStatsSummary(): void {
    const stats = this.callStats;
    console.log('\n========== API 调用统计 ==========');
    console.log(`总调用次数: ${stats.totalCalls}`);
    console.log(`成功次数: ${stats.successCount}`);
    console.log(`失败次数: ${stats.failureCount}`);
    console.log(`超时次数: ${stats.timeoutCount}`);
    console.log(`速率限制次数: ${stats.rateLimitCount}`);
    console.log(`总耗时: ${(stats.totalDurationMs / 1000).toFixed(2)}s`);
    console.log(`平均耗时: ${stats.averageDurationMs.toFixed(0)}ms`);
    if (stats.totalCalls > 0) {
      console.log(`成功率: ${((stats.successCount / stats.totalCalls) * 100).toFixed(1)}%`);
    }
    console.log('=================================\n');
  }
}

// ==================== 便捷函数 ====================

/**
 * 创建默认 LLM 客户端
 */
export function createLLMClient(config?: Partial<LLMConfig>): LLMClient {
  return new LLMClient(config);
}

// 默认客户端实例
let defaultClient: LLMClient | undefined;

/**
 * 获取默认 LLM 客户端 (单例)
 */
export function getDefaultClient(): LLMClient {
  if (!defaultClient) {
    defaultClient = new LLMClient();
  }
  return defaultClient;
}

// ==================== Mock 模式 ====================

/**
 * Mock LLM 响应函数
 * 在 dry-run 模式下使用，生成模拟的 LLM 输出
 */
export function mockLLMResponse(prompt: string): string {
  // 根据 prompt 内容生成合理的 mock 响应
  // 这里返回一个符合预期格式的 JSON 字符串

  // 随机生成通过概率 (40-90)
  const passProbability = Math.floor(Math.random() * 51) + 40;

  // 随机生成风险等级
  const riskLevels = ['high', 'medium', 'low'];
  const weights = [0.2, 0.5, 0.3];
  const riskLevel = weightedRandom(riskLevels, weights);

  // 预估得分
  const estimatedScore = Math.floor(passProbability * 0.9 + 10);

  // 关键风险点
  const keyRiskPoints = [
    '历史记录显示该条款得分波动较大',
    '最近一次检查扣分较多',
    '相关制度更新不及时',
    '人员培训记录不完整',
    '台账管理存在疏漏',
    '执行流程未完全落实',
    '自查频次不足',
    '整改措施落实进度缓慢',
  ];
  const selectedRiskPoints = shuffleArray(keyRiskPoints).slice(0, 3);

  // 风险原因
  const riskReasonings = [
    '根据该科室近6个月的历史数据，该条款得分呈下降趋势，主要问题集中在XX环节。',
    '检查发现该科室在XX方面存在制度执行不到位的情况，需要加强日常监督。',
    '对比同类科室数据，该科室在XX指标上明显偏低，建议重点关注。',
    '近期质控简报显示该条款扣分点反复出现，说明整改措施未形成长效机制。',
  ];
  const riskReasoning = riskReasonings[Math.floor(Math.random() * riskReasonings.length)];

  // 建议重点关注
  const recommendedFocus = [
    '建议科主任牵头组织专项整改，明确责任人和时间节点。',
    '建议完善相关制度和流程，加强日常执行监督。',
    '建议开展针对性培训，提高全员重视程度。',
    '建议建立长效机制，定期自查自纠。',
  ];
  const recommended = recommendedFocus[Math.floor(Math.random() * recommendedFocus.length)];

  const mockResponse = {
    passProbability,
    riskLevel,
    estimatedScore,
    keyRiskPoints: selectedRiskPoints,
    riskReasoning,
    recommendedFocus: recommended,
    historicalSimilarIssues: '上季度同类问题曾出现，已整改但需持续关注',
  };

  return JSON.stringify(mockResponse, null, 2);
}

/**
 * 加权随机选择
 */
function weightedRandom<T>(items: T[], weights: number[]): T {
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  let random = Math.random() * totalWeight;

  for (let i = 0; i < items.length; i++) {
    random -= weights[i];
    if (random <= 0) {
      return items[i];
    }
  }

  return items[items.length - 1];
}

/**
 * 打乱数组顺序
 */
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

