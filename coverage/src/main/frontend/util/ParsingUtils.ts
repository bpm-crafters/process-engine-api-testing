/*-
 * #%L
 * Camunda Process Test Coverage Sonar Plugin
 * %%
 * Copyright (C) 2019 - 2024 Camunda
 * %%
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 * #L%
 */
import type { CoverageContainer, Model, ParsedModel, Run, Suite } from '../api/api.ts';

type Visits = { nodes: Map<string, boolean>; flows: Set<string> };
type SuiteVisits = { visits: Visits; runs: Map<Run, Visits> };
const emptyVisits = (): Visits => ({ nodes: new Map(), flows: new Set() });

function coverage(visits: Visits, total: number): CoverageContainer {
    return {
        totalElementCount: total,
        coveredNodes: [...visits.nodes].map(([id, ended]) => ({ id, ended })),
        coveredNodeCount: visits.nodes.size,
        coveredSequenceFlows: [...visits.flows], coveredSequenceFlowCount: visits.flows.size,
        coverage: total === 0 ? 0 : (visits.nodes.size + visits.flows.size) / total,
    };
}

/** Index events once and aggregate visits at invocation, class, and model scope together. */
export function computeCoverage(suites: Suite[], models: Model[]): ParsedModel[] {
    const index = new Map(models.map(model => [model.key, {
        model, nodeIds: new Set(model.flowNodeIds), flowIds: new Set(model.sequenceFlowIds),
        visits: emptyVisits(), suites: new Map<Suite, SuiteVisits>(),
    }]));
    for (const suite of suites) {
        for (const run of suite.runs) {
            for (const event of run.events) {
                const entry = index.get(event.processModelKey);
                if (!entry) continue;
                let group = entry.suites.get(suite);
                if (!group) {
                    group = { visits: emptyVisits(), runs: new Map() };
                    entry.suites.set(suite, group);
                }
                let visits = group.runs.get(run);
                if (!visits) { visits = emptyVisits(); group.runs.set(run, visits); }
                const id = event.elementDefinitionKey;
                const isFlow = event.type === 'SEQUENCE_FLOW_TAKE';
                if (isFlow ? !entry.flowIds.has(id) : !entry.nodeIds.has(id)) continue;
                for (const target of [visits, group.visits, entry.visits]) {
                    if (isFlow) target.flows.add(id);
                    else target.nodes.set(id, target.nodes.get(id) === true || event.type === 'FLOW_NODE_END');
                }
            }
        }
    }
    return models.map(model => {
        const entry = index.get(model.key)!;
        const total = entry.nodeIds.size + entry.flowIds.size;
        return {
            key: model.key, xml: model.xml, ...coverage(entry.visits, total),
            suites: [...entry.suites].map(([suite, group]) => ({
                id: suite.id, name: suite.name, ...coverage(group.visits, total),
                runs: suite.runs.map(run => ({
                    id: run.id, name: run.name, ...coverage(group.runs.get(run) ?? emptyVisits(), total),
                })),
            })),
        };
    });
}
