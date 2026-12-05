import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Circle, Database, Layers3 } from 'lucide-react';
import { WORKFLOW_STAGES, type CapabilityStatus } from '../../shared/capabilities.ts';
import { api, type ArchitectureResponse } from '../lib/api.ts';
import type { NavRoute } from './AppShell.tsx';

interface ArchitectureViewProps {
  onNavigate: (route: NavRoute) => void;
}

function StatusText({ status, target }: { status: CapabilityStatus; target: string }) {
  if (status === 'implemented_stage_1') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5" />
        <span>Active ({target})</span>
      </span>
    );
  }
  if (status === 'foundation_schema') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 whitespace-nowrap">
        <Layers3 className="w-3.5 h-3.5" />
        <span>Schema ready · {target}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 whitespace-nowrap">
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
      <div className="p-6 space-y-4">
        <div className="h-24 bg-[#0d1522] border border-slate-800 rounded-md animate-pulse" />
        <div className="h-64 bg-[#0d1522] border border-slate-800 rounded-md animate-pulse" />
      </div>
    );
  }

  const activeCount = data.capabilities.filter((c) => c.status === 'implemented_stage_1').length;
  const schemaReadyCount = data.capabilities.filter((c) => c.status === 'foundation_schema').length;
  const plannedCount = data.capabilities.filter((c) => c.status === 'planned').length;

  const filteredSystems = data.systems.filter(
    (s) => systemFilter === 'all' || s.id === systemFilter
  );

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div>
        <h1 className="font-display text-lg font-semibold text-slate-100">
          Platform Architecture — 6 Systems & 25 Capabilities
        </h1>
        <p className="text-xs text-slate-400 mt-1 max-w-3xl leading-relaxed">
          RescueLedger 3.0 connects every disaster-intelligence capability through a shared relational data model and modular backend services. Stage 1 establishes the operational shell, geospatial command view, event management, immutable report ingestion, Evidence Ledger, and audit trail.
        </p>
      </div>

      {/* Real capability summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800 rounded-md bg-[#0d1522] divide-y lg:divide-y-0 lg:divide-x divide-slate-800 text-xs">
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-400">Active in Stage 1</div>
          <div className="font-mono text-xl font-semibold text-emerald-400 tabular-nums mt-0.5">
            {activeCount}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-400">Schema & API foundation</div>
          <div className="font-mono text-xl font-semibold text-sky-300 tabular-nums mt-0.5">
            {schemaReadyCount}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-400">Planned progressive modules</div>
          <div className="font-mono text-xl font-semibold text-slate-300 tabular-nums mt-0.5">
            {plannedCount}
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[11px] text-slate-400">Shared relational tables</div>
          <div className="font-mono text-xl font-semibold text-slate-100 tabular-nums mt-0.5">
            {data.dataModels.length}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-0.5 bg-[#0d1522] p-0.5 rounded-md border border-slate-800 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSystemFilter('all')}
            className={`px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap ${
              systemFilter === 'all' ? 'bg-[#162236] text-slate-100' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            All systems (6)
          </button>
          {data.systems.map((sys) => (
            <button
              key={sys.id}
              type="button"
              onClick={() => setSystemFilter(sys.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap ${
                systemFilter === sys.id ? 'bg-[#162236] text-slate-100' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              System {sys.id}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by workflow stage"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
          className="bg-[#0d1522] border border-slate-800 rounded-md px-3 py-1.5 text-xs text-slate-200"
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
              className="border border-slate-800/90 rounded-md bg-[#0d1522] overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-[#0b121e] border-b border-slate-800">
                <h2 className="text-sm font-semibold text-slate-100">{sys.name}</h2>
                <p className="text-xs text-slate-400 mt-0.5">{sys.summary}</p>
              </div>
              <div className="divide-y divide-slate-800/70 text-xs">
                {caps.map((cap) => (
                  <div
                    key={cap.number}
                    className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500">
                          {String(cap.number).padStart(2, '0')}.
                        </span>
                        <span className="font-semibold text-slate-100">{cap.name}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-[11px] text-slate-400">{cap.workflowStage}</span>
                      </div>
                      <p className="text-slate-300 leading-relaxed">{cap.description}</p>
                      <div className="text-[11px] font-mono text-slate-500">
                        Entities: {cap.sharedEntities.join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <StatusText status={cap.status} target={cap.stageTarget} />
                      {cap.routeKey && cap.routeKey !== 'architecture' && (
                        <button
                          type="button"
                          onClick={() => onNavigate(cap.routeKey as NavRoute)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 rounded transition-colors whitespace-nowrap"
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
      <section className="border border-slate-800 rounded-md bg-[#0d1522] overflow-hidden">
        <div className="px-5 py-3.5 bg-[#0b121e] border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Shared Relational Data Model ({data.dataModels.length} entities)
            </h2>
          </div>
          <span className="text-[11px] font-mono text-slate-400">{data.storageEngine}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] text-slate-400 bg-[#0b121e]/60">
                <th className="py-2.5 px-5 font-medium">Table</th>
                <th className="py-2.5 px-5 font-medium">Entity</th>
                <th className="py-2.5 px-5 font-medium">Relational links</th>
                <th className="py-2.5 px-5 font-medium text-right">Stored rows</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {data.dataModels.map((m) => (
                <tr key={m.table} className="hover:bg-[#111b2c]/50">
                  <td className="py-2.5 px-5 font-mono text-[11px] text-sky-300 whitespace-nowrap">
                    {m.table}
                  </td>
                  <td className="py-2.5 px-5 text-slate-100 font-medium whitespace-nowrap">
                    {m.label}
                  </td>
                  <td className="py-2.5 px-5 text-[11px] text-slate-400 font-mono">
                    {m.relations.join(' · ')}
                  </td>
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums text-slate-200">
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
