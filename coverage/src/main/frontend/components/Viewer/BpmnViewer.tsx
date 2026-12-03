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
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import Viewer from "bpmn-js/lib/NavigatedViewer";

export interface BpmnViewerData { highlightSequenceFlows: string[]; highlightFlowNodes: string[]; xml: string; }
export type BpmnViewerEvent = "RESET_ZOOM" | "ZOOM_IN" | "ZOOM_OUT";
export type BpmnViewerListener = { send: (event: BpmnViewerEvent) => void };
interface Props {
    showCoverage: boolean;
    showExpressions: boolean;
    data?: BpmnViewerData;
    className?: string;
    setListener?: (listener: BpmnViewerListener) => void;
}

const BpmnViewer = (props: Props) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewerRef = useRef<Viewer | undefined>(undefined);
    const [error, setError] = useState<string>();
    const listener = useMemo<BpmnViewerListener>(() => ({ send(event) {
        const viewer = viewerRef.current;
        if (event === 'RESET_ZOOM') viewer?.get('canvas').zoom('fit-viewport', true);
        else viewer?.get('zoomScroll').zoom(event === 'ZOOM_IN' ? 1 : -1);
    } }), []);
    useEffect(() => { props.setListener?.(listener); }, [listener, props.setListener]);
    useEffect(() => {
        if (!containerRef.current || !props.data) return;
        let cancelled = false;
        const viewer = new Viewer({ container: containerRef.current });
        viewerRef.current = viewer;
        setError(undefined);
        const data = props.data;
        (async () => {
            try {
                await viewer.importXML(data.xml);
                if (cancelled) return;
                const canvas = viewer.get('canvas');
                const registry = viewer.get('elementRegistry');
                canvas.zoom('fit-viewport', true);
                viewer.get('zoomScroll').toggle(false);
                if (props.showCoverage) {
                    for (const id of [...data.highlightFlowNodes, ...data.highlightSequenceFlows]) {
                        if (registry.get(id)) canvas.addMarker(id, 'highlight');
                    }
                }
                if (props.showExpressions) {
                    for (const element of registry.getAll()) {
                        const expression = element.businessObject?.conditionExpression?.body;
                        if (element.type !== 'bpmn:SequenceFlow' || !expression) continue;
                        const label = document.createElement('div');
                        label.className = 'bg-blue-700 text-white rounded-sm px-1 text-xs whitespace-nowrap';
                        label.textContent = expression;
                        viewer.get('overlays').add(element.id, { position: { bottom: -3, left: 0 }, html: label });
                    }
                }
            } catch (failure) {
                if (!cancelled) setError(`Unable to render BPMN: ${failure instanceof Error ? failure.message : String(failure)}`);
            }
        })();
        return () => { cancelled = true; viewerRef.current = undefined; viewer.destroy(); };
    }, [props.data, props.showCoverage, props.showExpressions]);
    return <div className={`h-[640px] overflow-hidden ${props.className || ''}`}>
        {error && <p role="alert" class="p-4 text-red-700">{error}</p>}
        <div ref={containerRef} className="h-[640px]" />
    </div>;
};
export default BpmnViewer;
