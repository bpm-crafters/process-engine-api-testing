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
import { useMemo, useReducer } from 'preact/hooks';
import { computeCoverage } from '../util/ParsingUtils';
import { initialSelection, selectionReducer } from '../util/ReportSelection';
import CoverageViewer from './Viewer/CoverageViewer';
import type { Report } from '../api/api';
import ModelSelection from './Viewer/ModelSelection';
import RunSummary from './Viewer/RunSummary';

interface Props {
    coverageData: Report;
    colors: { green: number; yellow: number };
    modelParam?: string | null;
    onModelChange?: (key: string | null) => void;
}

const CoverageReport = ({ coverageData, colors, modelParam, onModelChange }: Props) => {
    const coverage = useMemo(() => computeCoverage(coverageData.suites, coverageData.models), [coverageData]);
    const [selection, dispatch] = useReducer(selectionReducer,
        { models: coverageData.models, modelParam },
        ({ models, modelParam }) => initialSelection(models, modelParam));
    const selectedModel = coverage.find(model => model.key === selection.modelKey);
    const selectedSuite = selectedModel?.suites.find(suite => suite.id === selection.suiteId);
    const selectedRun = selectedSuite?.runs.find(run => run.id === selection.runId);
    const selectModel = (key: string | null) => {
        dispatch({ type: 'model', key });
        onModelChange?.(key);
    };

    return (
        <main class="min-h-screen w-full bg-slate-50 text-slate-900 p-6">
            <div class="max-w-5xl mx-auto space-y-6">
                <header><h1 class="text-2xl font-semibold">Process test coverage</h1></header>
                {coverageData.missingModels.length > 0 && <p role="status" class="p-4 bg-yellow-100 rounded-md">
                    BPMN models could not be retrieved for: {coverageData.missingModels.join(', ')}.
                    Their events are retained in report.json; diagrams and coverage totals are unavailable.
                </p>}
                {coverageData.models.length === 0 && <p class="p-4 bg-white rounded-md">No BPMN models were available for this test run.</p>}

                {!selectedModel && coverageData.models.length > 0 && <ModelSelection
                    onModelSelected={model => selectModel(model.key)} allModels={coverageData.models}
                    coverage={coverage} colors={colors} />}

                {selectedModel && <>
                    <header class="flex flex-wrap items-center justify-between gap-3">
                        <h2 class="text-lg font-semibold break-all">{selectedModel.key}</h2>
                        {coverageData.models.length > 1 && <button type="button"
                            class="text-sm underline rounded-sm focus-visible:outline-2 focus-visible:outline-blue-600"
                            onClick={() => selectModel(null)}>Back to model selection</button>}
                    </header>
                    <p class="text-sm text-gray-600 break-words" aria-live="polite">
                        Showing: {selectedSuite ? selectedSuite.name : 'All tests'}{selectedRun ? ` → ${selectedRun.name}` : ''}
                    </p>
                    <CoverageViewer selectedModel={selectedModel} selectedSuite={selectedSuite} selectedRun={selectedRun} />
                    <RunSummary selectedModel={selectedModel} selectedSuiteId={selection.suiteId}
                        selectedRunId={selection.runId} expandedSuiteIds={selection.expandedSuiteIds}
                        onOverviewSelected={() => dispatch({ type: 'overview' })}
                        onSuiteToggled={suiteId => dispatch({ type: 'toggleSuite', suiteId })}
                        onSuiteSelected={suiteId => dispatch({ type: 'suite', suiteId })}
                        onRunSelected={(suiteId, runId) => dispatch({ type: 'run', suiteId, runId })}
                        colors={colors} />
                </>}
            </div>
        </main>
    );
};

export default CoverageReport;
