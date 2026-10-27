import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { MarketSignalService } from './market-signal.service';
import { DEFAULT_MARKET_SIGNAL_CONFIG } from '../models/market-signal.model';

describe('MarketSignalService', () => {
  let service: MarketSignalService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MarketSignalService],
    });
    service = TestBed.inject(MarketSignalService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('PCR Bias Evaluation', () => {
    it('should classify PCR between 1.10 and 1.30 as BULLISH (+1)', () => {
      const res1 = service.evaluatePCR(1.10);
      expect(res1.bias).toBe('BULLISH');
      expect(res1.score).toBe(1);

      const res2 = service.evaluatePCR(1.25);
      expect(res2.bias).toBe('BULLISH');
      expect(res2.score).toBe(1);

      const res3 = service.evaluatePCR(1.30);
      expect(res3.bias).toBe('BULLISH');
      expect(res3.score).toBe(1);
    });

    it('should classify PCR between 0.70 and 0.90 as BEARISH (-1)', () => {
      const res1 = service.evaluatePCR(0.70);
      expect(res1.bias).toBe('BEARISH');
      expect(res1.score).toBe(-1);

      const res2 = service.evaluatePCR(0.82);
      expect(res2.bias).toBe('BEARISH');
      expect(res2.score).toBe(-1);

      const res3 = service.evaluatePCR(0.90);
      expect(res3.bias).toBe('BEARISH');
      expect(res3.score).toBe(-1);
    });

    it('should classify PCR between 0.91 and 1.09 as NEUTRAL (0)', () => {
      const res1 = service.evaluatePCR(0.95);
      expect(res1.bias).toBe('NEUTRAL');
      expect(res1.score).toBe(0);

      const res2 = service.evaluatePCR(1.05);
      expect(res2.bias).toBe('NEUTRAL');
      expect(res2.score).toBe(0);
    });

    it('should flag PCR > 1.30 as EXTREME_HIGH (score: 0, isExtreme: true)', () => {
      const res = service.evaluatePCR(1.45);
      expect(res.bias).toBe('EXTREME_HIGH');
      expect(res.score).toBe(0);
      expect(res.isExtreme).toBe(true);
    });

    it('should flag PCR < 0.70 as EXTREME_LOW (score: 0, isExtreme: true)', () => {
      const res = service.evaluatePCR(0.62);
      expect(res.bias).toBe('EXTREME_LOW');
      expect(res.score).toBe(0);
      expect(res.isExtreme).toBe(true);
    });

    it('should handle null, undefined, NaN, and zero PCR as INSUFFICIENT_DATA (score: 0)', () => {
      expect(service.evaluatePCR(null).bias).toBe('INSUFFICIENT_DATA');
      expect(service.evaluatePCR(undefined).bias).toBe('INSUFFICIENT_DATA');
      expect(service.evaluatePCR(NaN).bias).toBe('INSUFFICIENT_DATA');
      expect(service.evaluatePCR(0).bias).toBe('INSUFFICIENT_DATA');
      expect(service.evaluatePCR(-0.5).bias).toBe('INSUFFICIENT_DATA');
    });
  });

  describe('Advance-Decline Breadth Evaluation', () => {
    it('should classify A/D Ratio >= 2.00 as STRONG_POSITIVE (+1)', () => {
      const input = {
        summary: { total: 50, advances: 35, declines: 15, unchanged: 0 },
      };
      const res = service.evaluateBreadth(input);
      expect(res.bias).toBe('STRONG_POSITIVE');
      expect(res.score).toBe(1);
      expect(res.adRatio).toBe(2.33);
      expect(res.netAdvances).toBe(20);
    });

    it('should classify A/D Ratio between 1.30 and 1.99 as POSITIVE (+1)', () => {
      const input = {
        summary: { total: 50, advances: 30, declines: 20, unchanged: 0 },
      };
      const res = service.evaluateBreadth(input);
      expect(res.bias).toBe('POSITIVE');
      expect(res.score).toBe(1);
      expect(res.adRatio).toBe(1.5);
    });

    it('should classify A/D Ratio between 0.81 and 1.29 as NEUTRAL (0)', () => {
      const input = {
        summary: { total: 50, advances: 26, declines: 24, unchanged: 0 },
      };
      const res = service.evaluateBreadth(input);
      expect(res.bias).toBe('NEUTRAL');
      expect(res.score).toBe(0);
      expect(res.adRatio).toBe(1.08);
    });

    it('should classify A/D Ratio between 0.51 and 0.80 as NEGATIVE (-1)', () => {
      const input = {
        summary: { total: 50, advances: 18, declines: 32, unchanged: 0 },
      };
      const res = service.evaluateBreadth(input);
      expect(res.bias).toBe('NEGATIVE');
      expect(res.score).toBe(-1);
      expect(res.adRatio).toBe(0.56);
    });

    it('should classify A/D Ratio <= 0.50 as STRONG_NEGATIVE (-1)', () => {
      const input = {
        summary: { total: 50, advances: 14, declines: 36, unchanged: 0 },
      };
      const res = service.evaluateBreadth(input);
      expect(res.bias).toBe('STRONG_NEGATIVE');
      expect(res.score).toBe(-1);
      expect(res.adRatio).toBe(0.39);
    });

    it('should safely handle zero declines without divide-by-zero crashing', () => {
      const input = {
        summary: { total: 50, advances: 50, declines: 0, unchanged: 0 },
      };
      const res = service.evaluateBreadth(input);
      expect(res.adRatio).toBe(50);
      expect(res.bias).toBe('STRONG_POSITIVE');
      expect(res.score).toBe(1);
    });

    it('should handle empty or null breadth input gracefully', () => {
      const res = service.evaluateBreadth(null);
      expect(res.bias).toBe('INSUFFICIENT_DATA');
      expect(res.score).toBe(0);
    });
  });

  describe('Market Trend Evaluation', () => {
    it('should evaluate BULLISH (+1) when price is above VWAP with rising momentum', () => {
      const prices = [
        { price: 22500 },
        { price: 22520 },
        { price: 22550 },
        { price: 22580 },
        { price: 22610 },
      ];
      const res = service.evaluateTrend(prices, 22610, 22530);
      expect(res.trend).toBe('BULLISH');
      expect(res.score).toBe(1);
      expect(res.confirmationPassed).toBe(true);
    });

    it('should evaluate BEARISH (-1) when price is below VWAP with falling momentum', () => {
      const prices = [
        { price: 22650 },
        { price: 22620 },
        { price: 22590 },
        { price: 22560 },
        { price: 22530 },
      ];
      const res = service.evaluateTrend(prices, 22530, 22600);
      expect(res.trend).toBe('BEARISH');
      expect(res.score).toBe(-1);
      expect(res.confirmationPassed).toBe(true);
    });

    it('should handle insufficient price points (< 3 points) as INSUFFICIENT_DATA (0)', () => {
      const prices = [{ price: 22600 }, { price: 22605 }];
      const res = service.evaluateTrend(prices, 22605, 22600);
      expect(res.trend).toBe('INSUFFICIENT_DATA');
      expect(res.score).toBe(0);
    });
  });

  describe('Combined Signal Engine Truth Table', () => {
    it('should issue BUY CALL BIAS when PCR is Bullish, Breadth is Positive, and Trend is Bullish (+3 score)', () => {
      const pcrRes = service.evaluatePCR(1.20); // +1
      const breadthRes = service.evaluateBreadth({ summary: { total: 50, advances: 35, declines: 15 } }); // +1
      const trendRes = service.evaluateTrend([{ price: 22500 }, { price: 22550 }, { price: 22600 }, { price: 22650 }], 22650, 22550); // +1

      const combined = service.combineSignals(pcrRes, breadthRes, trendRes);
      expect(combined.indication).toBe('BUY CALL BIAS');
      expect(combined.totalScore).toBe(3);
      expect(combined.isAllAligned).toBe(true);
    });

    it('should issue BUY PUT BIAS when PCR is Bearish, Breadth is Negative, and Trend is Bearish (-3 score)', () => {
      const pcrRes = service.evaluatePCR(0.80); // -1
      const breadthRes = service.evaluateBreadth({ summary: { total: 50, advances: 14, declines: 36 } }); // -1
      const trendRes = service.evaluateTrend([{ price: 22650 }, { price: 22600 }, { price: 22550 }, { price: 22500 }], 22500, 22600); // -1

      const combined = service.combineSignals(pcrRes, breadthRes, trendRes);
      expect(combined.indication).toBe('BUY PUT BIAS');
      expect(combined.totalScore).toBe(-3);
      expect(combined.isAllAligned).toBe(true);
    });

    it('should issue WAIT when signals conflict (e.g. Bullish PCR, Negative Breadth, Bearish Trend)', () => {
      const pcrRes = service.evaluatePCR(1.20); // +1
      const breadthRes = service.evaluateBreadth({ summary: { total: 50, advances: 15, declines: 35 } }); // -1
      const trendRes = service.evaluateTrend([{ price: 22650 }, { price: 22600 }, { price: 22550 }, { price: 22500 }], 22500, 22600); // -1

      const combined = service.combineSignals(pcrRes, breadthRes, trendRes);
      expect(combined.indication).toBe('WAIT');
      expect(combined.isAllAligned).toBe(false);
      expect(combined.explanation).toContain('Conflicting signals');
    });

    it('should issue WAIT when PCR is in extreme zone (> 1.30 or < 0.70)', () => {
      const pcrRes = service.evaluatePCR(1.45); // Extreme high
      const breadthRes = service.evaluateBreadth({ summary: { total: 50, advances: 35, declines: 15 } }); // +1
      const trendRes = service.evaluateTrend([{ price: 22500 }, { price: 22550 }, { price: 22600 }, { price: 22650 }], 22650, 22550); // +1

      const combined = service.combineSignals(pcrRes, breadthRes, trendRes);
      expect(combined.indication).toBe('WAIT');
      expect(combined.explanation).toContain('Extreme PCR level detected');
    });

    it('should issue NO TRADE when critical signal data is missing or insufficient', () => {
      const pcrRes = service.evaluatePCR(null); // Insufficient
      const breadthRes = service.evaluateBreadth({ summary: { total: 50, advances: 35, declines: 15 } });
      const trendRes = service.evaluateTrend([{ price: 22500 }, { price: 22550 }], 22550, 22500);

      const combined = service.combineSignals(pcrRes, breadthRes, trendRes);
      expect(combined.indication).toBe('NO TRADE');
      expect(combined.isDataFresh).toBe(false);
    });
  });
});
