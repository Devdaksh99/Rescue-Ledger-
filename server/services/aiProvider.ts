import { serverConfig } from '../config.ts';

/**
 * Model-agnostic server-side AI intelligence gateway interface.
 * Stage 1 intentionally keeps UI decoupled from specific LLM providers and does not
 * fabricate automated extractions. Future stages (Capabilities 10, 11, 12, 14, 25)
 * bind directly to this server-only interface using `process.env.GEMINI_API_KEY`.
 */
export interface ClaimExtractionResult {
  status: 'not_enabled_stage_1';
  providerConfigured: boolean;
  message: string;
}

export interface IntelligenceProvider {
  readonly id: string;
  isConfigured(): boolean;
  describeStatus(): {
    providerId: string;
    configured: boolean;
    stage1Mode: string;
  };
  extractClaimsPlaceholder(reportId: string): ClaimExtractionResult;
}

class ServerIntelligenceGateway implements IntelligenceProvider {
  readonly id = 'server-side-agnostic-gateway';

  isConfigured(): boolean {
    return serverConfig.aiProviderConfigured;
  }

  describeStatus() {
    return {
      providerId: this.id,
      configured: this.isConfigured(),
      stage1Mode: 'Deterministic manual curation & provenance ledger (automated extraction scheduled for Stage 2)',
    };
  }

  extractClaimsPlaceholder(reportId: string): ClaimExtractionResult {
    return {
      status: 'not_enabled_stage_1',
      providerConfigured: this.isConfigured(),
      message: `Automated claim extraction for ${reportId} is scheduled for Stage 2. Manual claim logging is active in the Evidence Ledger.`,
    };
  }
}

export const intelligenceGateway = new ServerIntelligenceGateway();
