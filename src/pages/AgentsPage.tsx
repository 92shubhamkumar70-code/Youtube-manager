import { CheckSquare, Square } from 'lucide-react';
import { useState } from 'react';
import { DataStateBoundary } from '../components/ui/DataStateBoundary';
import { DemoNotice } from '../components/ui/DemoNotice';
import { SectionHeader } from '../components/ui/SectionHeader';
import { DEMO_AGENT_BLUEPRINTS } from '../data/demoData';
import type { DataViewState } from '../types/domain';

interface AgentsPageProps {
  agentPlans: Record<string, boolean>;
  viewState: DataViewState;
  onResetViewState: () => void;
  onToggleAgentPlan: (agentId: string) => void;
}

export function AgentsPage({
  agentPlans,
  viewState,
  onResetViewState,
  onToggleAgentPlan,
}: AgentsPageProps) {
  const [selectedId, setSelectedId] = useState(DEMO_AGENT_BLUEPRINTS[0].id);
  const activeAgent =
    DEMO_AGENT_BLUEPRINTS.find((a) => a.id === selectedId) ?? DEMO_AGENT_BLUEPRINTS[0];
  const isEnabled = agentPlans[activeAgent.id] ?? activeAgent.enabledInPlan;

  return (
    <div className="space-y-8">
      <p className="text-sm text-[#A3ADBD]">
        Review the planned roster of personal studio agents. No agents are running or connected to external AI APIs in Phase 1.
      </p>

      <DemoNotice
        message="Blueprint only — automated agent jobs will run through your future secure Node.js backend once AI providers and Supabase are connected."
        compact
      />

      <DataStateBoundary
        state={viewState}
        emptyTitle="No agent blueprints loaded"
        emptyDescription="Restore demo blueprints to configure your planned Phase 2 workflow roster."
        onEmptyAction={onResetViewState}
        onRetry={onResetViewState}
      >
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Roster Column */}
          <div className="rounded-xl border border-[#232833] bg-[#12151B] divide-y divide-[#1E232D] xl:col-span-5">
            {DEMO_AGENT_BLUEPRINTS.map((agent) => {
              const active = agent.id === selectedId;
              const planned = agentPlans[agent.id] ?? agent.enabledInPlan;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => setSelectedId(agent.id)}
                  className={`flex w-full items-start justify-between gap-3 p-4 text-left transition-colors cursor-pointer ${
                    active ? 'bg-[#171B22]' : 'hover:bg-[#151921]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#F1F3F6]">
                      {agent.name}
                    </div>
                    <div className="mt-1 text-xs text-[#A3ADBD]">{agent.role}</div>
                    <div className="mt-1.5 text-[11px] text-[#768195]">
                      {planned ? 'Included in Phase 2 plan' : 'Deferred from plan'}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-[#768195] shrink-0">
                    Blueprint
                  </span>
                </button>
              );
            })}
          </div>

          {/* Detail Inspector */}
          <div className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6 space-y-6 xl:col-span-7">
            <SectionHeader
              title={activeAgent.name}
              description={activeAgent.role}
              action={
                <button
                  type="button"
                  onClick={() => onToggleAgentPlan(activeAgent.id)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2F3645] bg-[#171B22] px-3.5 py-2 text-xs font-medium text-[#F1F3F6] transition-colors hover:bg-[#1C212A] whitespace-nowrap cursor-pointer"
                >
                  {isEnabled ? (
                    <CheckSquare className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4 text-[#768195]" aria-hidden="true" />
                  )}
                  {isEnabled ? 'In Phase 2 plan' : 'Add to Phase 2 plan'}
                </button>
              }
            />

            <div className="text-xs text-[#768195]">
              {activeAgent.cadence} · Not currently active
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#A3ADBD]">Planned responsibilities</h3>
              <ul className="mt-2.5 space-y-2 text-sm text-[#F1F3F6]">
                {activeAgent.responsibilities.map((item, idx) => (
                  <li key={idx} className="leading-relaxed text-[#A3ADBD]">
                    — {item}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-medium text-[#A3ADBD]">Future data dependencies</h3>
              <p className="mt-2 font-mono text-xs leading-relaxed text-[#768195]">
                {activeAgent.futureDataSources.join('  ·  ')}
              </p>
            </div>

            <div className="border-t border-[#1E232D] pt-5">
              <h3 className="text-xs font-medium text-[#A3ADBD]">
                Sample demo outputs (illustrative)
              </h3>
              <ul className="mt-2.5 space-y-2">
                {activeAgent.sampleOutputs.map((out, idx) => (
                  <li
                    key={idx}
                    className="rounded-lg bg-[#0F1217] px-3.5 py-2.5 text-xs text-[#A3ADBD]"
                  >
                    {out}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </DataStateBoundary>
    </div>
  );
}
