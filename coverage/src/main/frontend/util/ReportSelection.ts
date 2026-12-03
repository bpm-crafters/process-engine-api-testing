import type { Model } from '../api/api.ts';

export interface ReportSelection {
    modelKey: string | null;
    expandedSuiteIds: ReadonlySet<string>;
    suiteId?: string;
    runId?: string;
}

export type SelectionAction =
    | { type: 'model'; key: string | null }
    | { type: 'toggleSuite'; suiteId: string }
    | { type: 'suite'; suiteId: string }
    | { type: 'run'; suiteId: string; runId: string }
    | { type: 'overview' };

export function initialSelection(models: Pick<Model, 'key'>[], modelParam?: string | null): ReportSelection {
    const modelKey = models.find(model => model.key === modelParam)?.key
        ?? (models.length === 1 ? models[0].key : null);
    return { modelKey, expandedSuiteIds: new Set() };
}

/** Expansion is independent of the coverage scope currently shown in the diagram. */
export function selectionReducer(state: ReportSelection, action: SelectionAction): ReportSelection {
    switch (action.type) {
        case 'model': return { modelKey: action.key, expandedSuiteIds: new Set() };
        case 'overview': return { modelKey: state.modelKey, expandedSuiteIds: state.expandedSuiteIds };
        case 'toggleSuite': {
            const expandedSuiteIds = new Set(state.expandedSuiteIds);
            if (expandedSuiteIds.has(action.suiteId)) expandedSuiteIds.delete(action.suiteId);
            else expandedSuiteIds.add(action.suiteId);
            return { ...state, expandedSuiteIds };
        }
        case 'suite': return {
            modelKey: state.modelKey, suiteId: action.suiteId,
            expandedSuiteIds: new Set([...state.expandedSuiteIds, action.suiteId]),
        };
        case 'run': return {
            modelKey: state.modelKey, suiteId: action.suiteId, runId: action.runId,
            expandedSuiteIds: new Set([...state.expandedSuiteIds, action.suiteId]),
        };
    }
}
