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
import { CheckSquare, ChevronDown, ChevronRight } from 'lucide-preact';
import type { ParsedRun, ParsedSuite } from '../../api/api';

interface Props {
    selected: boolean;
    type: 'suite' | 'run';
    model: ParsedSuite | ParsedRun;
    onClick: () => void;
    expanded?: boolean;
    onToggle?: () => void;
    colors: { green: number; yellow: number };
}

const RunSummaryRow = ({ selected, type, model, onClick, expanded, onToggle, colors }: Props) => {
    const coverageColor = model.coverage >= colors.green ? 'bg-green-200'
        : model.coverage >= colors.yellow ? 'bg-yellow-200' : 'bg-red-200';
    const Chevron = expanded ? ChevronDown : ChevronRight;
    return <tr class={selected ? 'bg-gray-200 font-semibold' : 'hover:bg-gray-100'}>
        <td class={`text-left py-2 ${type === 'run' ? 'pl-8' : ''}`}>
            <div class="flex items-start gap-2">
                {type === 'suite' ? <button type="button" onClick={onToggle} aria-expanded={expanded}
                    aria-label={`${expanded ? 'Collapse' : 'Expand'} class ${model.name}`}
                    class="shrink-0 p-1 rounded-sm focus-visible:outline-2 focus-visible:outline-blue-600">
                    <Chevron size={16} aria-hidden="true" />
                </button> : <CheckSquare size={16} class="shrink-0 mt-1 text-gray-600" aria-hidden="true" />}
                <button type="button" onClick={onClick} aria-pressed={selected} title={model.name}
                    class="min-w-0 text-left py-1 px-1 rounded-sm break-words [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-blue-600">
                    {model.name}
                </button>
            </div>
        </td>
        <td class="text-right">{model.coveredNodeCount + model.coveredSequenceFlowCount}</td>
        <td class="text-right">{model.totalElementCount}</td>
        <td class="text-right pl-3 whitespace-nowrap">
            <span class={`inline-block rounded-sm px-2 py-1 ${coverageColor}`}>
                {(model.coverage * 100).toFixed(2)}%
            </span>
        </td>
    </tr>;
};

export default RunSummaryRow;
