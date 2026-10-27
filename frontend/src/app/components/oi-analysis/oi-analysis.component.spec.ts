import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';

import { OIAnalysisComponent } from './oi-analysis.component';
import { OptionChainService } from '../../services/option-chain.service';
import { MarketDataService } from '../../services/market-data.service';
import { MarketSignalService } from '../../services/market-signal.service';
import { OIAnalysisResponse, IndicesResponse } from '../../models/option-chain.model';
import { MarketBreadthResponse } from '../../models/market-breadth.model';

describe('OIAnalysisComponent', () => {
  let component: OIAnalysisComponent;
  let fixture: ComponentFixture<OIAnalysisComponent>;
  let optionChainService: OptionChainService;
  let marketDataService: MarketDataService;

  const mockIndicesResponse: IndicesResponse = {
    success: true,
    count: 2,
    data: [
      { id: 1, name: 'NIFTY 50', symbol: 'NIFTY', display_name: 'NIFTY 50', lot_size: 50, is_active: true },
      { id: 2, name: 'NIFTY BANK', symbol: 'BANKNIFTY', display_name: 'NIFTY Bank', lot_size: 15, is_active: true },
    ],
  };

  const mockOIAnalysisResponse: OIAnalysisResponse = {
    success: true,
    data: {
      underlyingPrice: 22600,
      timestamp: '2026-10-24T10:00:00.000Z',
      pcr: {
        oi: 1.22,
        volume: 1.15,
      },
      totalOI: {
        calls: 100000,
        puts: 122000,
        total: 222000,
      },
      totalVolume: {
        calls: 50000,
        puts: 57500,
      },
      sentiment: {
        overall: 'bullish',
        score: 2,
        signals: [
          { type: 'bullish', reason: 'Put OI is higher than Call OI' },
        ],
      },
      maxOISTrikes: {
        call: { strike: 22800, oi: 25000 },
        put: { strike: 22400, oi: 28000 },
      },
      oiChange: {
        calls: 5000,
        puts: 12000,
        net: 7000,
      },
      supportResistance: {
        support: [{ strike: 22400, oi: 28000, type: 'support' }],
        resistance: [{ strike: 22800, oi: 25000, type: 'resistance' }],
      },
      maxPain: {
        strike: 22550,
        distanceFromSpot: -50,
      },
      atmOIAnalysis: {
        atmStrike: 22600,
        ceOI: 8000,
        peOI: 9600,
        totalOI: 17600,
        pcr: '1.20',
      },
    },
  };

  const mockBreadthResponse: MarketBreadthResponse = {
    success: true,
    index: 'NIFTY 50',
    timestamp: '2026-10-24T10:00:00.000Z',
    summary: {
      total: 50,
      advances: 36,
      declines: 12,
      unchanged: 2,
      adRatio: 3.0,
      advancePercent: 72,
      declinePercent: 24,
      unchangedPercent: 4,
    },
    data: [],
  };

  const mockHistoryResponse = {
    success: true,
    count: 5,
    data: [
      { id: 1, index_id: 1, price: 22520, timestamp: '2026-10-24T09:15:00.000Z', created_at: '...' },
      { id: 2, index_id: 1, price: 22540, timestamp: '2026-10-24T09:20:00.000Z', created_at: '...' },
      { id: 3, index_id: 1, price: 22570, timestamp: '2026-10-24T09:25:00.000Z', created_at: '...' },
      { id: 4, index_id: 1, price: 22590, timestamp: '2026-10-24T09:30:00.000Z', created_at: '...' },
      { id: 5, index_id: 1, price: 22600, timestamp: '2026-10-24T09:35:00.000Z', created_at: '...' },
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OIAnalysisComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        MarketSignalService,
      ],
    }).compileComponents();

    optionChainService = TestBed.inject(OptionChainService);
    marketDataService = TestBed.inject(MarketDataService);

    vi.spyOn(optionChainService, 'getIndices').mockReturnValue(of(mockIndicesResponse));
    vi.spyOn(optionChainService, 'getOIAnalysis').mockReturnValue(of(mockOIAnalysisResponse));
    vi.spyOn(optionChainService, 'getHistoricalPrices').mockReturnValue(of(mockHistoryResponse as any));
    vi.spyOn(marketDataService, 'getMarketBreadth').mockReturnValue(of(mockBreadthResponse));

    fixture = TestBed.createComponent(OIAnalysisComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the OIAnalysisComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should calculate BUY CALL BIAS when PCR is bullish, breadth is positive, and trend is bullish', () => {
    const signal = component.marketSignal();
    expect(signal).toBeTruthy();
    expect(signal?.indication).toBe('BUY CALL BIAS');
    expect(signal?.totalScore).toBe(3);
    expect(signal?.pcrSignal.score).toBe(1);
    expect(signal?.breadthSignal.score).toBe(1);
    expect(signal?.trendSignal.score).toBe(1);
  });

  it('should render the Market Signal indicator panel in the UI', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const signalCard = compiled.querySelector('.market-signal-card');
    expect(signalCard).toBeTruthy();
    expect(signalCard?.classList.contains('signal-buy-call')).toBe(true);

    const badge = compiled.querySelector('.indication-badge');
    expect(badge?.textContent).toContain('BUY CALL BIAS');

    const scorePill = compiled.querySelector('.score-pill');
    expect(scorePill?.textContent).toContain('+3 / 3');

    const pcrStat = compiled.querySelector('.pcr-card .stat-value');
    expect(pcrStat?.textContent).toContain('1.220');

    const breadthStat = compiled.querySelector('.breadth-card .stat-value');
    expect(breadthStat?.textContent).toContain('A/D 3.00');
  });

  it('should evaluate to WAIT when breadth conflicts with bullish PCR', () => {
    // Declines dominate
    const negativeBreadth: MarketBreadthResponse = {
      ...mockBreadthResponse,
      summary: {
        total: 50,
        advances: 10,
        declines: 38,
        unchanged: 2,
        adRatio: 0.26,
        advancePercent: 20,
        declinePercent: 76,
        unchangedPercent: 4,
      },
    };

    vi.spyOn(marketDataService, 'getMarketBreadth').mockReturnValue(of(negativeBreadth));
    component.loadAnalysis();
    fixture.detectChanges();

    const signal = component.marketSignal();
    expect(signal).toBeTruthy();
    expect(signal?.indication).toBe('WAIT');
    expect(signal?.isAllAligned).toBe(false);
  });

  it('should evaluate to NO TRADE when breadth API returns an error or is missing', () => {
    vi.spyOn(marketDataService, 'getMarketBreadth').mockReturnValue(throwError(() => new Error('Network error')));
    component.loadAnalysis();
    fixture.detectChanges();

    const signal = component.marketSignal();
    expect(signal).toBeTruthy();
    expect(signal?.indication).toBe('NO TRADE');
    expect(signal?.breadthSignal.bias).toBe('INSUFFICIENT_DATA');
  });

  it('should toggle auto-refresh correctly', () => {
    expect(component.autoRefreshEnabled()).toBe(true);
    component.toggleAutoRefresh();
    expect(component.autoRefreshEnabled()).toBe(false);
    component.toggleAutoRefresh();
    expect(component.autoRefreshEnabled()).toBe(true);
  });

  it('should return correct indication classes and icons', () => {
    expect(component.getIndicationClass('BUY CALL BIAS')).toBe('signal-buy-call');
    expect(component.getIndicationClass('BUY PUT BIAS')).toBe('signal-buy-put');
    expect(component.getIndicationClass('WAIT')).toBe('signal-wait');
    expect(component.getIndicationClass('NO TRADE')).toBe('signal-no-trade');

    expect(component.getIndicationIcon('BUY CALL BIAS')).toBe('trending_up');
    expect(component.getIndicationIcon('BUY PUT BIAS')).toBe('trending_down');
    expect(component.getIndicationIcon('WAIT')).toBe('hourglass_empty');
    expect(component.getIndicationIcon('NO TRADE')).toBe('block');
  });
});
