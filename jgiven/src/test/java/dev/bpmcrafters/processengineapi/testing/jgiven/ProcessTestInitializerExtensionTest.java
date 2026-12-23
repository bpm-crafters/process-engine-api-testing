package dev.bpmcrafters.processengineapi.testing.jgiven;

import dev.bpmcrafters.processengineapi.testing.api.ProcessTestContext;
import dev.bpmcrafters.processengineapi.testing.api.ProcessTestQueryApi;
import dev.bpmcrafters.processengineapi.testing.bootstrap.EventType;
import dev.bpmcrafters.processengineapi.testing.bootstrap.ProcessEvent;
import dev.bpmcrafters.processengineapi.testing.coverage.CoverageCollector;
import dev.bpmcrafters.processengineapi.testing.coverage.TestExecution;
import kotlin.Unit;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtensionContext;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProcessTestInitializerExtensionTest {
  @Test
  void closesTheEngineContextWhenModelRetrievalFailsAndPreservesBothFailures() throws Exception {
    var junit = mock(ExtensionContext.class);
    var root = mock(ExtensionContext.class);
    var store = mock(ExtensionContext.Store.class);
    var rootStore = mock(ExtensionContext.Store.class);
    var context = mock(ProcessTestContext.class);
    var query = mock(ProcessTestQueryApi.class);
    var collector = new CoverageCollector(report -> Unit.INSTANCE);
    collector.forExecution(new TestExecution("test", List.of(getClass()), getClass().getDeclaredMethod("fixture")))
      .record(new ProcessEvent(EventType.FLOW_NODE_START, "start", "startEvent", "order", 0L));
    when(junit.getUniqueId()).thenReturn("test");
    when(junit.getRoot()).thenReturn(root);
    when(junit.getStore(any())).thenReturn(store);
    when(root.getStore(any())).thenReturn(rootStore);
    when(store.remove("test", ProcessTestContext.class)).thenReturn(context);
    when(rootStore.computeIfAbsent(eq("coverageCollector"), any(), eq(CoverageCollector.class))).thenReturn(collector);
    when(context.query()).thenReturn(query);
    var queryFailure = new IllegalStateException("Model query failed");
    var closeFailure = new IllegalStateException("Context cleanup failed");
    when(query.getProcessModelXml("order")).thenThrow(queryFailure);
    doThrow(closeFailure).when(context).close();

    assertThatThrownBy(() -> new ProcessTestInitializerExtension().afterEach(junit))
      .isSameAs(queryFailure)
      .satisfies(error -> assertThat(error.getSuppressed()).containsExactly(closeFailure));
    verify(context).close();
  }

  private void fixture() {}
}
