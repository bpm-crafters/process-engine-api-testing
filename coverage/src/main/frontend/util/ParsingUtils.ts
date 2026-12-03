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
import type { CoverageContainer, CoveredNode, Model, ParsedModel, ParsedSuite, ProcessEvent, Suite } from "../api/api.ts";

function summarize(events: ProcessEvent[], model: Model): CoverageContainer {
    const nodes = new Map<string, CoveredNode>();
    const flows = new Set<string>();
    for (const event of events) {
        if (event.processModelKey !== model.key) continue;
        const id = event.elementDefinitionKey;
        if (event.type === 'SEQUENCE_FLOW_TAKE' && model.sequenceFlowIds.includes(id)) flows.add(id);
        if (event.type !== 'SEQUENCE_FLOW_TAKE' && model.flowNodeIds.includes(id)) {
            nodes.set(id, { id, ended: nodes.get(id)?.ended === true || event.type === 'FLOW_NODE_END' });
        }
    }
    const total = model.flowNodeIds.length + model.sequenceFlowIds.length;
    return {
        totalElementCount: total,
        coveredNodes: [...nodes.values()], coveredNodeCount: nodes.size,
        coveredSequenceFlows: [...flows], coveredSequenceFlowCount: flows.size,
        coverage: total === 0 ? 0 : (nodes.size + flows.size) / total,
    };
}

export const computeCoverage = (suites: Suite[], models: Model[]): ParsedModel[] => models.map(model => {
    const allEvents = suites.flatMap(suite => suite.runs.flatMap(run => run.events));
    const parsedSuites: ParsedSuite[] = suites
        .filter(suite => suite.runs.some(run => run.events.some(event => event.processModelKey === model.key)))
        .map(suite => ({
            id: suite.id, name: suite.name,
            ...summarize(suite.runs.flatMap(run => run.events), model),
            runs: suite.runs.map(run => ({ id: run.id, name: run.name, ...summarize(run.events, model) })),
        }));
    return { key: model.key, xml: model.xml, suites: parsedSuites, ...summarize(allEvents, model) };
});
