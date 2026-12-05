import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Circle, Database, Layers3 } from 'lucide-react';
import { WORKFLOW_STAGES, type CapabilityStatus } from '../../shared/capabilities.ts';
import { api, type ArchitectureResponse } from '../lib/api.ts';
import type { NavRoute } from './AppShell.tsx';
import {
  IntelligenceMetric,
  LoadingState,
  SectionHeader,
  SegmentedTabs,
} from './ui/WorkspacePrimitives.tsx';

interface ArchitectureViewProps {
  onNavigate: (route: NavRoute) => void;
}

function StatusText({ status, target }: { status: CapabilityStatus; target: string }) {
  if (status === 'implemented_stage_1') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#65C58A] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Active · {target}</span>
      </span>
    );
  }
  if (status === 'foundation_schema') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#78A9E8] whitespace-nowrap">
        <Layers3 className="w-3.5 h-3.5" />
        <span>Schema ready · {target}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-[#75818D] whitespace-nowrap">
      <Circle className="w-3 h-3" />
      <span>Planned · {target}</span>
    </span>
  );
}

export function ArchitectureView({ onNavigate }: ArchitectureViewProps) {
  const [data, setData] = useState<ArchitectureResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [systemFilter, setSystemFilter] = useState<string>('all');
  const [stageFilter, setStageFilter] = useState<string>('all');

  useEffect(() => {
    api
      .getArchitecture()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="p-5 lg:p-7 max-w-[1600px] mx-auto">
        <LoadingState rows={7} />
      </div>
    );
  }

  const activeCount = data.capabilities.filter((c) => c.status === 'implemented_stage_1').length;
  const schemaReadyCount = data.capabilities.filter((c) => c.status === 'foundation_schema').length;
  const plannedCount = data.capabilities.filter((c) => c.status === 'planned').length;

  const filteredSystems = data.systems.filter(
    (s) => systemFilter === 'all' || s.id === systemFilter
  );

  const systemOptions = [
    { value: 'all', label: 'All systems', count: data.systems.length },
    ...data.systems.map((sys) => ({ value: sys.id, label: `System ${sys.id}` })),
  ];

  return (
    <div className="p-5 lg:p-7 space-y-6 max-w-[1600px] mx-auto">
      <SectionHeader
        title="Platform Architecture — 6 Systems & 25 Capabilities"
        subtitle="RescueLedger 3.0 connects every disaster-intelligence capability through a shared relational data model and modular backend services. Stage 1 establishes the operational shell, geospatial command workspace, event management, immutable report ingestion, Evidence Ledger, and audit trail."
      />

      {/* Real capability summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rl-surface rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07]">
        <div className="px-5 py-4">
          <IntelligenceMetric
            label="Active in Stage 1"
            value={activeCount}
            tone="verified"
            size="md"
          />
        </div>
        <div className="px-5 py-4">
          <IntelligenceMetric
            label="Schema & API foundation"
            value={schemaReadyCount}
            tone="info"
            size="md"
          />
        </div>
        <div className="px-5 py-4">
          <IntelligenceMetric
            label="Planned progressive modules"
            value={plannedCount}
            tone="muted"
            size="md"
          />
        </div>
        <div className="px-5 py-4">
          <IntelligenceMetric
            label="Shared relational tables"
            value={data.dataModels.length}
            tone="default"
            size="md"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <SegmentedTabs
          compact
          value={systemFilter}
          onChange={setSystemFilter}
          options={systemOptions}
        />

        <select
          aria-label="Filter by workflow stage"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="rl-input px-3 py-1.5 text-xs"
        >
          <option value="all">All workflow stages</option>
          {WORKFLOW_STAGES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Systems & Capabilities list */}
      <div className="space-y-4">
        {filteredSystems.map((sys) => {
          const caps = data.capabilities.filter(
            (c) =>
              c.systemId === sys.id &&
              (stageFilter === 'all' || c.workflowStage === stageFilter)
          );
          if (caps.length === 0) return null;

          return (
            <section
              key={sys.id}
              className="rl-surface rounded-xl overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-[#0D1117]/50 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm font-medium text-[#F2F4F6]">{sys.name}</h2>
                  <p className="text-xs text-[#75818D] mt-0.5">{sys.summary}</p>
                </div>
                {sys.id === 'A' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('intelligence')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#78A9E8] hover:bg-white/[0.05] border border-white/[0.08] rounded-md transition-colors whitespace-nowrap"
                  >
                    <span>Open Hazard Intelligence</span>
                    <ArrowUpRight className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="divide-y divide-white/[0.06] text-xs">
                {caps.map((cap) => (
                  <div
                    key={cap.number}
                    className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#1B232C]/40 transition-colors"
                  >
                    <div className="space-y-1 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-[#75818D] tabular-nums">
                          {String(cap.number).padStart(2, '0')}.
                        </span>
                        <span className="font-medium text-[#F2F4F6]">{cap.name}</span>
                        <span className="text-[#75818D]" aria-hidden="true">·</span>
                        <span className="text-[11px] text-[#A6B0BA]">{cap.workflowStage}</span>
                      </div>
                      <p className="text-[#A6B0BA] leading-relaxed">{cap.description}</p>
                      <div className="text-[11px] font-mono text-[#75818D]">
                        Entities: {cap.sharedEntities.join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <StatusText status={cap.status} target={cap.stageTarget} />
                      {cap.routeKey && cap.routeKey !== 'architecture' && (
                        <button
                          type="button"
                          onClick={() => onNavigate(cap.routeKey as NavRoute)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#78A9E8] bg-[#78A9E8]/10 hover:bg-[#78A9E8]/20 rounded-md transition-colors whitespace-nowrap"
                        >
                          <span>Open</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {/* Live Shared Data Model Inventory */}
      <section className="rl-surface rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0D1117]/50 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#78A9E8]" />
            <h2 className="font-display text-sm font-medium text-[#F2F4F6]">
              Shared Relational Data Model ({data.dataModels.length} entities)
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#75818D]">{data.storageEngine}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] text-[11px] text-[#75818D] bg-[#141A21]">
                <th className="py-2.5 px-5 font-medium">Table</th>
                <th className="py-2.5 px-5 font-medium">Entity</th>
                <th className="py-2.5 px-5 font-medium">Relational links</th>
                <th className="py-2.5 px-5 font-medium text-right">Stored rows</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {data.dataModels.map((m) => (
                <tr key={m.table} className="hover:bg-[#1B232C]/45 transition-colors">
                  <td className="py-2.5 px-5 font-mono text-[11px] text-[#78A9E8] whitespace-nowrap">
                    {m.table}
                  </td>
                  <td className="py-2.5 px-5 text-[#F2F4F6] font-medium whitespace-nowrap">
                    {m.label}
                  </td>
                  <td className="py-2.5 px-5 text-[11px] text-[#75818D] font-mono">
                    {m.relations.join(' · ')}
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums text-[#F2F4F6]">
                    {m.recordCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
