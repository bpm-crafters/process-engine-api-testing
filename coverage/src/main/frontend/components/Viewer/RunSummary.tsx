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
import { Fragment } from 'preact';
import type { ParsedModel } from '../../api/api';
import RunSummaryRow from './RunSummaryRow';

interface Props {
    selectedModel: ParsedModel;
    selectedSuiteId?: string;
    selectedRunId?: string;
    expandedSuiteIds: ReadonlySet<string>;
    onOverviewSelected: () => void;
    onSuiteToggled: (suiteId: string) => void;
    onSuiteSelected: (suiteId: string) => void;
    onRunSelected: (suiteId: string, runId: string) => void;
    colors: { green: number; yellow: number };
}

const RunSummary = (props: Props) => <fieldset class="border border-gray-300 rounded-md p-4">
    <legend class="px-2 text-sm font-medium text-gray-700">Test coverage</legend>
    <button type="button" onClick={props.onOverviewSelected} aria-pressed={!props.selectedSuiteId}
        class="mb-3 px-3 py-1 border rounded-sm aria-pressed:bg-gray-200 focus-visible:outline-2 focus-visible:outline-blue-600">
        All tests
    </button>
    <table class="table-fixed w-full">
        <caption class="sr-only">Coverage by test class and invocation for {props.selectedModel.key}</caption>
        <colgroup><col /><col class="w-16" /><col class="w-16" /><col class="w-24" /></colgroup>
        <thead><tr class="bg-divider">
            <th scope="col" class="text-left py-2 pl-3">Class / test</th>
            <th scope="col" class="text-right">Covered</th>
            <th scope="col" class="text-right">Total</th>
            <th scope="col" class="text-right pr-2">Coverage</th>
        </tr></thead>
        <tbody>
            {props.selectedModel.suites.length === 0 && <tr><td colSpan={4} class="text-center p-4">
                This model contains no test runs.
            </td></tr>}
            {props.selectedModel.suites.map(suite => <Fragment key={suite.id}>
                <RunSummaryRow type="suite" selected={props.selectedSuiteId === suite.id && !props.selectedRunId}
                    expanded={props.expandedSuiteIds.has(suite.id)} model={suite}
                    onToggle={() => props.onSuiteToggled(suite.id)}
                    onClick={() => props.onSuiteSelected(suite.id)} colors={props.colors} />
                {props.expandedSuiteIds.has(suite.id) && suite.runs.map(run => <RunSummaryRow key={run.id}
                    type="run" selected={props.selectedSuiteId === suite.id && props.selectedRunId === run.id} model={run}
                    onClick={() => props.onRunSelected(suite.id, run.id)} colors={props.colors} />)}
            </Fragment>)}
        </tbody>
    </table>
</fieldset>;

export default RunSummary;
