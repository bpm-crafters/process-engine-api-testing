import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { initialSelection, selectionReducer } from '../../main/frontend/util/ReportSelection.ts';

test('valid model links select the requested model; invalid links leave model switching available', () => {
    const models = [{ key: 'order' }, { key: 'invoice' }];
    assert.equal(initialSelection(models, 'invoice').modelKey, 'invoice');
    assert.equal(initialSelection(models, 'missing').modelKey, null);
    assert.equal(initialSelection([{ key: 'order' }], 'missing').modelKey, 'order');
});

test('expanding and collapsing classes does not change the selected test coverage', () => {
    const initial = initialSelection([{ key: 'order' }]);
    const selected = selectionReducer(initial, { type: 'run', suiteId: 'outer/nested', runId: 'repetition-2' });
    const collapsed = selectionReducer(selected, { type: 'toggleSuite', suiteId: 'outer/nested' });
    assert.equal(collapsed.runId, 'repetition-2');
    assert.equal(collapsed.suiteId, 'outer/nested');
    assert.equal(collapsed.expandedSuiteIds.has('outer/nested'), false);
    assert.equal(selected.expandedSuiteIds.has('outer/nested'), true);
    const expandedOther = selectionReducer(collapsed, { type: 'toggleSuite', suiteId: 'other' });
    assert.equal(expandedOther.runId, 'repetition-2');
    assert.equal(expandedOther.expandedSuiteIds.has('other'), true);
});

test('class and overall coverage can be restored without losing the browsing position', () => {
    const run = selectionReducer(initialSelection([{ key: 'order' }]), { type: 'run', suiteId: 'class', runId: 'test' });
    const suite = selectionReducer(run, { type: 'suite', suiteId: 'class' });
    assert.equal(suite.runId, undefined);
    assert.equal(suite.suiteId, 'class');
    const overview = selectionReducer(suite, { type: 'overview' });
    assert.equal(overview.suiteId, undefined);
    assert.equal(overview.runId, undefined);
    assert.equal(overview.modelKey, 'order');
    assert.equal(overview.expandedSuiteIds.has('class'), true);
});

test('switching models or returning to model selection clears the previous model test scope', () => {
    const run = selectionReducer(initialSelection([{ key: 'order' }]), { type: 'run', suiteId: 'class', runId: 'test' });
    for (const key of ['invoice', null]) {
        const changed = selectionReducer(run, { type: 'model', key });
        assert.equal(changed.modelKey, key);
        assert.equal(changed.suiteId, undefined);
        assert.equal(changed.runId, undefined);
        assert.equal(changed.expandedSuiteIds.size, 0);
    }
});
