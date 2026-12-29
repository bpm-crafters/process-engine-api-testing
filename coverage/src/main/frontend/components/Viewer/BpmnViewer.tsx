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
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import Viewer from 'bpmn-js/lib/NavigatedViewer';
import type Canvas from 'diagram-js/lib/core/Canvas';
import type ElementRegistry from 'diagram-js/lib/core/ElementRegistry';
import type Overlays from 'diagram-js/lib/features/overlays/Overlays';
import type ZoomScroll from 'diagram-js/lib/navigation/zoomscroll/ZoomScroll';

interface Services { canvas: Canvas; elementRegistry: ElementRegistry; overlays: Overlays; zoomScroll: ZoomScroll; }
type DiagramViewer = Viewer<Services>;
export interface BpmnViewerData { highlightSequenceFlows: string[]; highlightFlowNodes: string[]; xml: string; }
export type BpmnViewerEvent = 'RESET_ZOOM' | 'ZOOM_IN' | 'ZOOM_OUT';
export type BpmnViewerListener = { send: (event: BpmnViewerEvent) => void };
interface Props {
    showCoverage: boolean;
    showExpressions: boolean;
    data?: BpmnViewerData;
    className?: string;
    setListener?: (listener: BpmnViewerListener) => void;
}

function fitViewport(viewer: DiagramViewer) {
    const canvas = viewer.get('canvas');
    const { width, height } = canvas.getSize();
    canvas.zoom('fit-viewport', { x: width / 2, y: height / 2 });
}

const BpmnViewer = (props: Props) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewerRef = useRef<DiagramViewer | undefined>(undefined);
    const readyRef = useRef(false);
    const importQueue = useRef(Promise.resolve());
    const highlightedIds = useRef(new Set<string>());
    const [loadedXml, setLoadedXml] = useState<string>();
    const [error, setError] = useState<string>();
    const listener = useMemo<BpmnViewerListener>(() => ({ send(event) {
        const viewer = viewerRef.current;
        if (!viewer || !readyRef.current) return;
        if (event === 'RESET_ZOOM') fitViewport(viewer);
        else viewer.get('zoomScroll').stepZoom(event === 'ZOOM_IN' ? 1 : -1);
    } }), []);
    useEffect(() => { props.setListener?.(listener); }, [listener, props.setListener]);

    // Keep the canvas alive across changes to selection, markers, and display options.
    useEffect(() => {
        if (!containerRef.current) return;
        const viewer = new Viewer<Services>({ container: containerRef.current });
        viewerRef.current = viewer;
        return () => { readyRef.current = false; viewerRef.current = undefined; viewer.destroy(); };
    }, []);

    const xml = props.data?.xml;
    const ready = xml !== undefined && loadedXml === xml;
    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer || xml === undefined) return;
        let cancelled = false;
        readyRef.current = false;
        setLoadedXml(undefined);
        setError(undefined);
        // Serialize imports: an older async import must never overwrite a newer model.
        importQueue.current = importQueue.current.then(async () => {
            if (cancelled || viewerRef.current !== viewer) return;
            try {
                await viewer.importXML(xml);
                if (cancelled || viewerRef.current !== viewer) return;
                fitViewport(viewer);
                viewer.get('zoomScroll').toggle(false);
                highlightedIds.current.clear();
                readyRef.current = true;
                setLoadedXml(xml);
            } catch (failure) {
                if (!cancelled && viewerRef.current === viewer) {
                    setError(`Unable to render BPMN: ${failure instanceof Error ? failure.message : String(failure)}`);
                }
            }
        });
        return () => { cancelled = true; };
    }, [xml]);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer || !props.data || loadedXml !== props.data.xml) return;
        const canvas = viewer.get('canvas');
        const registry = viewer.get('elementRegistry');
        for (const id of highlightedIds.current) {
            if (registry.get(id)) canvas.removeMarker(id, 'highlight');
        }
        highlightedIds.current.clear();
        if (props.showCoverage) {
            for (const id of [...props.data.highlightFlowNodes, ...props.data.highlightSequenceFlows]) {
                if (registry.get(id)) {
                    canvas.addMarker(id, 'highlight');
                    highlightedIds.current.add(id);
                }
            }
        }
    }, [loadedXml, props.data, props.showCoverage]);

    useEffect(() => {
        const viewer = viewerRef.current;
        if (!viewer || xml === undefined || loadedXml !== xml) return;
        const registry = viewer.get('elementRegistry');
        const overlays = viewer.get('overlays');
        overlays.remove({ type: 'coverage-expression' });
        if (props.showExpressions) {
            for (const element of registry.getAll()) {
                const object = element.businessObject as { conditionExpression?: { body?: unknown } } | undefined;
                const expression = object?.conditionExpression?.body;
                if (element.type !== 'bpmn:SequenceFlow' || typeof expression !== 'string' || !expression) continue;
                const label = document.createElement('div');
                label.className = 'bg-blue-700 text-white rounded-sm px-1 text-xs whitespace-nowrap';
                label.textContent = expression;
                overlays.add(element.id, 'coverage-expression', { position: { bottom: -3, left: 0 }, html: label });
            }
        }
    }, [loadedXml, xml, props.showExpressions]);

    return <div className={`relative h-[640px] overflow-hidden ${props.className || ''}`}>
        {error && <p role="alert" class="absolute z-10 p-4 text-red-700">{error}</p>}
        {!ready && !error && <p role="status" class="absolute z-10 p-4 text-gray-600">Loading diagram…</p>}
        <div ref={containerRef} className="h-[640px]" />
    </div>;
};
export default BpmnViewer;
