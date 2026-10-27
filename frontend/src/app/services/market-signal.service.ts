import { Injectable } from '@angular/core';
import {
  MarketSignalConfig,
  MarketSignalResult,
  PCRSignalResult,
  BreadthSignalResult,
  TrendSignalResult,
  DEFAULT_MARKET_SIGNAL_CONFIG,
} from '../models/market-signal.model';

@Injectable({
  providedIn: 'root',
})
export class MarketSignalService {
  /**
   * Evaluate Put-Call Ratio (PCR) Bias according to configured boundaries:
   * - 1.10 to 1.30: Bullish bias / CALL preference (+1)
   * - 0.70 to 0.90: Bearish bias / PUT preference (-1)
   * - 0.91 to 1.09: Neutral bias (0)
   * - > 1.30 or < 0.70: Extreme PCR rules (require additional confirmation, score: 0)
   * - Missing / invalid / <= 0: Insufficient data (score: 0)
   */
  evaluatePCR(pcrValue: number | null | undefined, config: MarketSignalConfig = DEFAULT_MARKET_SIGNAL_CONFIG): PCRSignalResult {
    if (pcrValue === null || pcrValue === undefined || isNaN(pcrValue) || pcrValue <= 0) {
      return {
        pcr: null,
        bias: 'INSUFFICIENT_DATA',
        score: 0,
        isExtreme: false,
        statusText: 'Insufficient Data',
        reason: 'PCR data unavailable, stale, or non-positive',
      };
    }

    const pcr = parseFloat(pcrValue.toFixed(3));

    // Extreme High PCR (> 1.30)
    if (pcr > config.pcrExtremeHigh) {
      return {
        pcr,
        bias: 'EXTREME_HIGH',
        score: 0,
        isExtreme: true,
        statusText: 'Extreme High (Caution)',
        reason: `PCR ${pcr.toFixed(3)} > ${config.pcrExtremeHigh.toFixed(2)} indicates potential overbought / short squeeze. Requires extra confirmation before CALL entry.`,
      };
    }

    // Bullish PCR (1.10 to 1.30)
    if (pcr >= config.pcrBullishMin && pcr <= config.pcrBullishMax) {
      return {
        pcr,
        bias: 'BULLISH',
        score: 1,
        isExtreme: false,
        statusText: 'Bullish (CALL Bias)',
        reason: `PCR ${pcr.toFixed(3)} in bullish band [${config.pcrBullishMin.toFixed(2)} - ${config.pcrBullishMax.toFixed(2)}] indicates strong put writing floor.`,
      };
    }

    // Neutral PCR (0.91 to 1.09)
    if (pcr >= config.pcrNeutralMin && pcr <= config.pcrNeutralMax) {
      return {
        pcr,
        bias: 'NEUTRAL',
        score: 0,
        isExtreme: false,
        statusText: 'Neutral / Range-Bound',
        reason: `PCR ${pcr.toFixed(3)} in neutral zone [${config.pcrNeutralMin.toFixed(2)} - ${config.pcrNeutralMax.toFixed(2)}] suggests equilibrium between buyers and sellers.`,
      };
    }

    // Bearish PCR (0.70 to 0.90)
    if (pcr >= config.pcrBearishMin && pcr <= config.pcrBearishMax) {
      return {
        pcr,
        bias: 'BEARISH',
        score: -1,
        isExtreme: false,
        statusText: 'Bearish (PUT Bias)',
        reason: `PCR ${pcr.toFixed(3)} in bearish band [${config.pcrBearishMin.toFixed(2)} - ${config.pcrBearishMax.toFixed(2)}] indicates heavy call writing overhead.`,
      };
    }

    // Extreme Low PCR (< 0.70)
    if (pcr < config.pcrExtremeLow) {
      return {
        pcr,
        bias: 'EXTREME_LOW',
        score: 0,
        isExtreme: true,
        statusText: 'Extreme Low (Caution)',
        reason: `PCR ${pcr.toFixed(3)} < ${config.pcrExtremeLow.toFixed(2)} indicates oversold conditions. Reversal risk warrants extra confirmation before PUT entry.`,
      };
    }

    // Boundary edge cases
    return {
      pcr,
      bias: 'NEUTRAL',
      score: 0,
      isExtreme: false,
      statusText: 'Neutral',
      reason: `PCR ${pcr.toFixed(3)} is in an unclassified transition zone.`,
    };
  }

  /**
   * Evaluate Market Breadth (Advance-Decline) for the full NIFTY 50 universe:
   * - A/D Ratio >= 2.00: Strong positive breadth (+1)
   * - A/D Ratio >= 1.30 and < 2.00: Positive breadth (+1)
   * - A/D Ratio > 0.80 and < 1.30: Neutral breadth (0)
   * - A/D Ratio > 0.50 and <= 0.80: Negative breadth (-1)
   * - A/D Ratio <= 0.50: Strong negative breadth (-1)
   */
  evaluateBreadth(breadthInput: any, config: MarketSignalConfig = DEFAULT_MARKET_SIGNAL_CONFIG): BreadthSignalResult {
    if (!breadthInput) {
      return {
        total: 0,
        advances: 0,
        declines: 0,
        unchanged: 0,
        adRatio: 0,
        netAdvances: 0,
        advancePercent: 0,
        bias: 'INSUFFICIENT_DATA',
        score: 0,
        statusText: 'Insufficient Data',
        reason: 'Advance-Decline data is not available',
      };
    }

    let advances = 0;
    let declines = 0;
    let unchanged = 0;
    let total = 0;

    // Check if input is a summary object or raw array of stocks
    if (breadthInput.summary) {
      advances = parseInt(breadthInput.summary.advances || 0, 10);
      declines = parseInt(breadthInput.summary.declines || 0, 10);
      unchanged = parseInt(breadthInput.summary.unchanged || 0, 10);
      total = parseInt(breadthInput.summary.total || advances + declines + unchanged, 10);
    } else if (Array.isArray(breadthInput.data)) {
      total = breadthInput.data.length;
      for (const item of breadthInput.data) {
        if (item.category === 'advance' || (item.category !== 'decline' && item.isPositive === 'Y') || (typeof item.changePercent === 'number' && item.changePercent > 0.001)) {
          advances++;
        } else if (item.category === 'decline' || (item.category !== 'advance' && item.isPositive === 'N' && (item.contributionPoints !== 0 || item.changePercent !== 0))) {
          declines++;
        } else {
          unchanged++;
        }
      }
    } else if (breadthInput.advances !== undefined) {
      advances = parseInt(breadthInput.advances || 0, 10);
      declines = parseInt(breadthInput.declines || 0, 10);
      unchanged = parseInt(breadthInput.unchanged || 0, 10);
      total = parseInt(breadthInput.total || advances + declines + unchanged, 10);
    }

    if (total === 0 && advances === 0 && declines === 0) {
      return {
        total: 0,
        advances: 0,
        declines: 0,
        unchanged: 0,
        adRatio: 0,
        netAdvances: 0,
        advancePercent: 0,
        bias: 'INSUFFICIENT_DATA',
        score: 0,
        statusText: 'Insufficient Data',
        reason: 'No stock breadth records found for index',
      };
    }

    // Safe division for A/D ratio
    let adRatio = 0;
    if (declines > 0) {
      adRatio = parseFloat((advances / declines).toFixed(2));
    } else if (advances > 0) {
      adRatio = advances;
    } else {
      adRatio = 1.0;
    }

    const netAdvances = advances - declines;
    const activeStocks = advances + declines;
    const advancePercent = activeStocks > 0 ? parseFloat(((advances / activeStocks) * 100).toFixed(1)) : 0;

    // Strong Positive (>= 2.00)
    if (adRatio >= config.adStrongPositive) {
      return {
        total,
        advances,
        declines,
        unchanged,
        adRatio,
        netAdvances,
        advancePercent,
        bias: 'STRONG_POSITIVE',
        score: 1,
        statusText: 'Strong Positive Breadth',
        reason: `A/D Ratio ${adRatio} &ge; ${config.adStrongPositive} with +${netAdvances} net advances shows overwhelming market participation.`,
      };
    }

    // Positive (>= 1.30 and < 2.00)
    if (adRatio >= config.adPositive) {
      return {
        total,
        advances,
        declines,
        unchanged,
        adRatio,
        netAdvances,
        advancePercent,
        bias: 'POSITIVE',
        score: 1,
        statusText: 'Positive Breadth',
        reason: `A/D Ratio ${adRatio} shows solid advancing momentum (+${netAdvances} net advances).`,
      };
    }

    // Neutral (> 0.80 and < 1.30)
    if (adRatio > config.adNeutralLower && adRatio < config.adNeutralUpper) {
      return {
        total,
        advances,
        declines,
        unchanged,
        adRatio,
        netAdvances,
        advancePercent,
        bias: 'NEUTRAL',
        score: 0,
        statusText: 'Neutral Breadth',
        reason: `A/D Ratio ${adRatio} shows mixed market breadth (${advances} Adv / ${declines} Dec).`,
      };
    }

    // Negative (> 0.50 and <= 0.80)
    if (adRatio > config.adNegative && adRatio <= config.adNeutralLower) {
      return {
        total,
        advances,
        declines,
        unchanged,
        adRatio,
        netAdvances,
        advancePercent,
        bias: 'NEGATIVE',
        score: -1,
        statusText: 'Negative Breadth',
        reason: `A/D Ratio ${adRatio} shows declining pressure (${netAdvances} net declines).`,
      };
    }

    // Strong Negative (<= 0.50)
    return {
      total,
      advances,
      declines,
      unchanged,
      adRatio,
      netAdvances,
      advancePercent,
      bias: 'STRONG_NEGATIVE',
      score: -1,
      statusText: 'Strong Negative Breadth',
      reason: `A/D Ratio ${adRatio} &le; ${config.adNegative} shows broad market-wide selloff (${declines} Declines).`,
    };
  }

  /**
   * Evaluate Market Trend using NIFTY spot prices, VWAP, EMA 9 vs EMA 21, and Price Structure:
   * - Price relative to VWAP (Above VWAP = Bullish, Below VWAP = Bearish)
   * - EMA 9 vs EMA 21 (EMA 9 > EMA 21 = Bullish, EMA 9 < EMA 21 = Bearish)
   * - Higher Highs & Higher Lows (HH/HL) vs Lower Highs & Lower Lows (LH/LL)
   */
  evaluateTrend(
    priceHistory: Array<{ price: number | string; timestamp?: string }> = [],
    currentSpot: number,
    sessionVwap: number | null = null
  ): TrendSignalResult {
    const spot = parseFloat(String(currentSpot || 0));
    if (isNaN(spot) || spot <= 0) {
      return {
        spotPrice: 0,
        vwap: null,
        ema9: null,
        ema21: null,
        structure: 'INSUFFICIENT_DATA',
        trend: 'INSUFFICIENT_DATA',
        score: 0,
        confirmationPassed: false,
        statusText: 'Insufficient Data',
        reason: 'Current spot price is invalid or unavailable',
        candleCount: 0,
      };
    }

    // Extract valid chronological prices
    const prices: number[] = (priceHistory || [])
      .map((p) => parseFloat(String(p.price || 0)))
      .filter((p) => !isNaN(p) && p > 0);

    // If spot is not in prices, append it as latest
    if (prices.length === 0 || Math.abs(prices[prices.length - 1] - spot) > 0.01) {
      prices.push(spot);
    }

    if (prices.length < 3) {
      return {
        spotPrice: spot,
        vwap: sessionVwap,
        ema9: null,
        ema21: null,
        structure: 'INSUFFICIENT_DATA',
        trend: 'INSUFFICIENT_DATA',
        score: 0,
        confirmationPassed: false,
        statusText: 'Insufficient Price History',
        reason: `Only ${prices.length} price point(s) recorded. Minimum 3 points required for trend evaluation.`,
        candleCount: prices.length,
      };
    }

    // Calculate EMA 9 and EMA 21
    const ema9 = this.calculateEMA(prices, 9);
    const ema21 = this.calculateEMA(prices, 21);

    // Determine Price Structure (HH/HL vs LH/LL)
    const structure = this.analyzePriceStructure(prices);

    // Factor 1: Price relative to VWAP
    let vwapBullish = false;
    let vwapBearish = false;
    if (sessionVwap !== null && sessionVwap > 0) {
      if (spot >= sessionVwap) vwapBullish = true;
      if (spot <= sessionVwap) vwapBearish = true;
    }

    // Factor 2: EMA 9 vs EMA 21
    let emaBullish = false;
    let emaBearish = false;
    if (ema9 !== null && ema21 !== null) {
      if (ema9 > ema21) emaBullish = true;
      if (ema9 < ema21) emaBearish = true;
    } else if (prices.length >= 2) {
      // Fallback short-term slope if fewer than 21 periods
      const slope = prices[prices.length - 1] - prices[0];
      if (slope > 0) emaBullish = true;
      if (slope < 0) emaBearish = true;
    }

    // Factor 3: Price structure
    const structureBullish = structure === 'HIGHER_HIGHS_HIGHER_LOWS';
    const structureBearish = structure === 'LOWER_HIGHS_LOWER_LOWS';

    // Bullish condition: Price >= VWAP AND (EMA9 > EMA21 OR structure is HH/HL)
    const isBullish = (vwapBullish || sessionVwap === null) && (emaBullish || structureBullish);

    // Bearish condition: Price <= VWAP AND (EMA9 < EMA21 OR structure is LH/LL)
    const isBearish = (vwapBearish || sessionVwap === null) && (emaBearish || structureBearish);

    if (isBullish && !isBearish) {
      return {
        spotPrice: spot,
        vwap: sessionVwap,
        ema9,
        ema21,
        structure,
        trend: 'BULLISH',
        score: 1,
        confirmationPassed: true,
        statusText: 'Bullish Uptrend',
        reason: `Price (₹${spot.toFixed(2)}) is ${sessionVwap ? 'above VWAP (₹' + sessionVwap.toFixed(2) + ')' : 'rising'} with ${ema9 && ema21 ? 'EMA 9 > EMA 21' : 'positive momentum'}.`,
        candleCount: prices.length,
      };
    }

    if (isBearish && !isBullish) {
      return {
        spotPrice: spot,
        vwap: sessionVwap,
        ema9,
        ema21,
        structure,
        trend: 'BEARISH',
        score: -1,
        confirmationPassed: true,
        statusText: 'Bearish Downtrend',
        reason: `Price (₹${spot.toFixed(2)}) is ${sessionVwap ? 'below VWAP (₹' + sessionVwap.toFixed(2) + ')' : 'falling'} with ${ema9 && ema21 ? 'EMA 9 < EMA 21' : 'downward momentum'}.`,
        candleCount: prices.length,
      };
    }

    return {
      spotPrice: spot,
      vwap: sessionVwap,
      ema9,
      ema21,
      structure,
      trend: 'SIDEWAYS',
      score: 0,
      confirmationPassed: false,
      statusText: 'Sideways / Consolidation',
      reason: `Conflicting intraday trend signals: Price is consolidating near VWAP/EMAs without clear directional breakout.`,
      candleCount: prices.length,
    };
  }

  /**
   * Combine PCR, Advance-Decline, and Trend signals into a unified Option Buying Signal:
   *
   * Scoring Model:
   * - Bullish PCR (+1) | Bearish PCR (-1) | Neutral (0)
   * - Positive Breadth (+1) | Negative Breadth (-1) | Neutral (0)
   * - Bullish Trend (+1) | Bearish Trend (-1) | Sideways/Unconfirmed (0)
   *
   * Signal Truth Table:
   * - Bullish + Positive + Bullish -> BUY CALL BIAS (Score: +3)
   * - Bearish + Negative + Bearish -> BUY PUT BIAS (Score: -3)
   * - Any Conflicting Signals -> WAIT
   * - Missing / Stale Data -> NO TRADE
   */
  combineSignals(
    pcrResult: PCRSignalResult,
    breadthResult: BreadthSignalResult,
    trendResult: TrendSignalResult,
    dataTimestamp?: string
  ): MarketSignalResult {
    const totalScore = pcrResult.score + breadthResult.score + trendResult.score;
    const timestamp = dataTimestamp || new Date().toISOString();

    // Check for insufficient / missing data
    if (
      pcrResult.bias === 'INSUFFICIENT_DATA' ||
      breadthResult.bias === 'INSUFFICIENT_DATA' ||
      trendResult.trend === 'INSUFFICIENT_DATA'
    ) {
      return {
        indication: 'NO TRADE',
        totalScore,
        pcrSignal: pcrResult,
        breadthSignal: breadthResult,
        trendSignal: trendResult,
        explanation: 'One or more required signal feeds are missing or insufficient. Trading paused for data integrity.',
        timestamp,
        isDataFresh: false,
        isAllAligned: false,
      };
    }

    // BUY CALL BIAS: All 3 signals must align Bullish (+1)
    if (pcrResult.score === 1 && breadthResult.score === 1 && trendResult.score === 1) {
      return {
        indication: 'BUY CALL BIAS',
        totalScore: 3,
        pcrSignal: pcrResult,
        breadthSignal: breadthResult,
        trendSignal: trendResult,
        explanation: `All 3 independent signals aligned BULLISH (+3): PCR (${pcrResult.pcr !== null ? pcrResult.pcr.toFixed(3) : pcrResult.pcr}) confirms put writing support, market breadth (+${breadthResult.netAdvances} net advances, A/D ${breadthResult.adRatio}) confirms participation, and NIFTY trend is bullish. Entry confirmed.`,
        timestamp,
        isDataFresh: true,
        isAllAligned: true,
      };
    }

    // BUY PUT BIAS: All 3 signals must align Bearish (-1)
    if (pcrResult.score === -1 && breadthResult.score === -1 && trendResult.score === -1) {
      return {
        indication: 'BUY PUT BIAS',
        totalScore: -3,
        pcrSignal: pcrResult,
        breadthSignal: breadthResult,
        trendSignal: trendResult,
        explanation: `All 3 independent signals aligned BEARISH (-3): PCR (${pcrResult.pcr !== null ? pcrResult.pcr.toFixed(3) : pcrResult.pcr}) confirms call writing resistance, market breadth (${breadthResult.declines} declines, A/D ${breadthResult.adRatio}) confirms broad selling, and NIFTY trend is bearish. Entry confirmed.`,
        timestamp,
        isDataFresh: true,
        isAllAligned: true,
      };
    }

    // Extreme PCR Warning Notice
    if (pcrResult.isExtreme) {
      return {
        indication: 'WAIT',
        totalScore,
        pcrSignal: pcrResult,
        breadthSignal: breadthResult,
        trendSignal: trendResult,
        explanation: `Extreme PCR level detected (${pcrResult.pcr !== null ? pcrResult.pcr.toFixed(3) : pcrResult.pcr}). Extreme reading indicates potential reversal / exhaustion risk. Wait for market structure confirmation.`,
        timestamp,
        isDataFresh: true,
        isAllAligned: false,
      };
    }

    // Conflicting or Neutral signals
    const conflicts: string[] = [];
    conflicts.push(`PCR is ${pcrResult.bias}`);
    conflicts.push(`Breadth is ${breadthResult.bias}`);
    conflicts.push(`Trend is ${trendResult.trend}`);

    return {
      indication: 'WAIT',
      totalScore,
      pcrSignal: pcrResult,
      breadthSignal: breadthResult,
      trendSignal: trendResult,
      explanation: `Conflicting signals detected (${conflicts.join(', ')} | Score: ${totalScore > 0 ? '+' : ''}${totalScore}). High-probability entry requires confluence across all 3 indicators.`,
      timestamp,
      isDataFresh: true,
      isAllAligned: false,
    };
  }

  // =========================================================================
  // Technical Indicators Helpers (Pure Mathematical Functions)
  // =========================================================================

  /**
   * Exponential Moving Average (EMA) calculation.
   * EMA_t = Price_t * alpha + EMA_prev * (1 - alpha)
   */
  private calculateEMA(prices: number[], period: number): number | null {
    if (!prices || prices.length < 2) return null;
    const effectivePeriod = Math.min(period, prices.length);
    const alpha = 2 / (effectivePeriod + 1);

    // Initial SMA for seed
    let ema = prices.slice(0, effectivePeriod).reduce((sum, p) => sum + p, 0) / effectivePeriod;

    for (let i = effectivePeriod; i < prices.length; i++) {
      ema = prices[i] * alpha + ema * (1 - alpha);
    }

    return Math.round(ema * 100) / 100;
  }

  /**
   * Price Structure analysis (Higher Highs & Higher Lows vs Lower Highs & Lower Lows)
   */
  private analyzePriceStructure(prices: number[]): 'HIGHER_HIGHS_HIGHER_LOWS' | 'LOWER_HIGHS_LOWER_LOWS' | 'SIDEWAYS' | 'INSUFFICIENT_DATA' {
    if (prices.length < 3) return 'INSUFFICIENT_DATA';

    let higherCount = 0;
    let lowerCount = 0;

    for (let i = 1; i < prices.length; i++) {
      if (prices[i] > prices[i - 1]) higherCount++;
      if (prices[i] < prices[i - 1]) lowerCount++;
    }

    if (higherCount >= prices.length * 0.65) return 'HIGHER_HIGHS_HIGHER_LOWS';
    if (lowerCount >= prices.length * 0.65) return 'LOWER_HIGHS_LOWER_LOWS';
    return 'SIDEWAYS';
  }
}
