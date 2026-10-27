/**
 * Market Signal Models for Open Interest Analysis
 * Defines data structures for PCR Bias, Advance-Decline Breadth, Market Trend,
 * and the Combined Option Buying Signal Indicator.
 */

export type SignalIndication = 'BUY CALL BIAS' | 'BUY PUT BIAS' | 'WAIT' | 'NO TRADE';
export type MarketIndicationType = SignalIndication;

export type PCRBiasType = 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'EXTREME_HIGH' | 'EXTREME_LOW' | 'INSUFFICIENT_DATA';

export type BreadthBiasType = 'STRONG_POSITIVE' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE' | 'STRONG_NEGATIVE' | 'INSUFFICIENT_DATA';

export type MarketTrendType = 'BULLISH' | 'BEARISH' | 'SIDEWAYS' | 'REVERSAL_UNCONFIRMED' | 'INSUFFICIENT_DATA';

export interface PCRSignalResult {
  pcr: number | null;
  bias: PCRBiasType;
  score: number; // +1, -1, 0
  isExtreme: boolean;
  statusText: string;
  reason: string;
}

export interface BreadthSignalResult {
  total: number;
  advances: number;
  declines: number;
  unchanged: number;
  adRatio: number;
  netAdvances: number;
  advancePercent: number;
  bias: BreadthBiasType;
  score: number; // +1, -1, 0
  statusText: string;
  reason: string;
}

export interface TrendSignalResult {
  spotPrice: number;
  vwap: number | null;
  ema9: number | null;
  ema21: number | null;
  structure: 'HIGHER_HIGHS_HIGHER_LOWS' | 'LOWER_HIGHS_LOWER_LOWS' | 'SIDEWAYS' | 'INSUFFICIENT_DATA';
  trend: MarketTrendType;
  score: number; // +1, -1, 0
  confirmationPassed: boolean;
  statusText: string;
  reason: string;
  candleCount: number;
}

export interface MarketSignalResult {
  indication: SignalIndication;
  totalScore: number; // -3 to +3
  pcrSignal: PCRSignalResult;
  breadthSignal: BreadthSignalResult;
  trendSignal: TrendSignalResult;
  explanation: string;
  timestamp: string;
  isDataFresh: boolean;
  isAllAligned: boolean;
}

export interface MarketSignalConfig {
  pcrBullishMin: number; // 1.10
  pcrBullishMax: number; // 1.30
  pcrBearishMin: number; // 0.70
  pcrBearishMax: number; // 0.90
  pcrNeutralMin: number; // 0.91
  pcrNeutralMax: number; // 1.09
  pcrExtremeHigh: number; // 1.30
  pcrExtremeLow: number; // 0.70

  adStrongPositive: number; // 2.00
  adPositive: number; // 1.30
  adNeutralLower: number; // 0.80
  adNeutralUpper: number; // 1.30
  adNegative: number; // 0.50
}

export const DEFAULT_MARKET_SIGNAL_CONFIG: MarketSignalConfig = {
  pcrBullishMin: 1.10,
  pcrBullishMax: 1.30,
  pcrBearishMin: 0.70,
  pcrBearishMax: 0.90,
  pcrNeutralMin: 0.91,
  pcrNeutralMax: 1.09,
  pcrExtremeHigh: 1.30,
  pcrExtremeLow: 0.70,

  adStrongPositive: 2.00,
  adPositive: 1.30,
  adNeutralLower: 0.80,
  adNeutralUpper: 1.30,
  adNegative: 0.50,
};
