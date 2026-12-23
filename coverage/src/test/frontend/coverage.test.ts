import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { computeCoverage } from '../../main/frontend/util/ParsingUtils.ts';
import type { Model, ProcessEvent, Suite } from '../../main/frontend/api/api.ts';

const model: Model = { key: 'order', xml: '', totalElementCount: 3,
    flowNodeIds: ['start', 'end'], sequenceFlowIds: ['flow'] };
const event = (type: ProcessEvent['type'], id: string, key = 'order'): ProcessEvent => ({
    type, elementDefinitionKey: id, processModelKey: key, elementType: '', timestamp: 0,
});
const suite = (events: ProcessEvent[]): Suite => ({ id: 'suite', name: 'Outer → Nested', testClasses: [],
    runs: [{ id: 'one', name: 'first', method: 'first()', events }] });

test('deduplicates node and flow events and excludes unknown elements and other models', () => {
    const result = computeCoverage([suite([
        event('FLOW_NODE_START', 'start'), event('FLOW_NODE_END', 'start'),
        event('FLOW_NODE_START', 'start'), event('SEQUENCE_FLOW_TAKE', 'flow'),
        event('SEQUENCE_FLOW_TAKE', 'flow'), event('FLOW_NODE_START', 'unknown'),
        event('FLOW_NODE_START', 'end', 'other'),
    ])], [model])[0];
    assert.equal(result.coverage, 2 / 3);
    assert.deepEqual(result.coveredNodes, [{ id: 'start', ended: true }]);
    assert.deepEqual(result.coveredSequenceFlows, ['flow']);
});

test('aggregates ended state across repeated invocations without merging their identities', () => {
    const input = suite([event('FLOW_NODE_START', 'start')]);
    input.runs.push({ id: 'two', name: 'second', method: 'first()', events: [event('FLOW_NODE_END', 'start')] });
    const result = computeCoverage([input], [model])[0];
    assert.equal(result.coverage, 1 / 3);
    assert.deepEqual(result.coveredNodes, [{ id: 'start', ended: true }]);
    assert.deepEqual(result.suites[0].runs.map(run => run.id), ['one', 'two']);
});

test('unvisited and empty models have finite zero coverage', () => {
    assert.equal(computeCoverage([], [model])[0].coverage, 0);
    assert.equal(computeCoverage([], [{ ...model, totalElementCount: 0, flowNodeIds: [], sequenceFlowIds: [] }])[0].coverage, 0);
});

test('separates model and class aggregates while retaining empty invocations and source order', () => {
    const other: Model = { ...model, key: 'invoice' };
    const first = suite([event('FLOW_NODE_START', 'start'), event('SEQUENCE_FLOW_TAKE', 'flow')]);
    first.runs.push({ id: 'empty', name: 'empty', method: 'empty()', events: [] });
    first.runs.push({ id: 'invoice-only', name: 'invoice only', method: 'invoice()', events: [event('FLOW_NODE_START', 'end', 'invoice')] });
    const second = { ...suite([event('FLOW_NODE_END', 'start'), event('FLOW_NODE_START', 'end')]), id: 'second-class' };
    const input = [first, second];
    const before = JSON.stringify(input);
    const [order, invoice] = computeCoverage(input, [model, other]);
    assert.equal(order.coverage, 1);
    assert.equal(invoice.coverage, 1 / 3);
    assert.deepEqual(order.coveredNodes, [{ id: 'start', ended: true }, { id: 'end', ended: false }]);
    assert.deepEqual(order.suites.map(suite => suite.id), ['suite', 'second-class']);
    assert.deepEqual(invoice.suites.map(suite => suite.id), ['suite']);
    assert.equal(order.suites[0].coverage, 2 / 3);
    assert.equal(order.suites[1].coverage, 2 / 3);
    assert.deepEqual(order.suites[0].runs.map(run => run.id), ['one', 'empty', 'invoice-only']);
    assert.equal(order.suites[0].runs[1].coverage, 0);
    assert.equal(order.suites[0].runs[2].coverage, 0);
    assert.equal(JSON.stringify(input), before);
});
