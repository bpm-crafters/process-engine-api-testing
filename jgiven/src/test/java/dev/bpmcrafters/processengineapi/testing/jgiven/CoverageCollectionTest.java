package dev.bpmcrafters.processengineapi.testing.jgiven;

import com.tngtech.jgiven.junit5.DualScenarioTest;
import dev.bpmcrafters.processengineapi.testing.api.ProcessTestContext;
import dev.bpmcrafters.processengineapi.testing.bootstrap.EventType;
import dev.bpmcrafters.processengineapi.testing.config.UseProcessTestInitializer;
import dev.bpmcrafters.processengineapi.testing.coverage.CoverageCollector;
import dev.bpmcrafters.processengineapi.testing.coverage.CoverageReportWriter;
import kotlin.Unit;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.extension.AfterAllCallback;
import org.junit.jupiter.api.extension.AfterEachCallback;
import org.junit.jupiter.api.extension.BeforeAllCallback;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.extension.ExtensionContext;
import org.junit.platform.launcher.core.LauncherDiscoveryRequestBuilder;
import org.junit.platform.launcher.core.LauncherFactory;
import org.junit.platform.launcher.listeners.SummaryGeneratingListener;

import java.util.ArrayList;
import java.util.List;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.platform.engine.discovery.DiscoverySelectors.selectClass;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.ArgumentMatchers.anyString;

/** Exercises real Jupiter store shutdown, initializer wiring, and JGiven scenario execution. */
class CoverageCollectionTest {

  @TempDir
  Path reportDirectory;

  @Test
  void reportsCoverageOnceAfterAllClassesAndNestedScenariosHaveFinished() throws Exception {
    CoverageProbe.reports.clear();
    CoverageProbe.collectors.clear();
    CoverageProbe.closedScenarios = 0;
    CoverageProbe.reportDirectory = reportDirectory;
    var summary = new SummaryGeneratingListener();
    var request = LauncherDiscoveryRequestBuilder.request()
      .selectors(selectClass(OrderScenarios.class), selectClass(OtherOrderScenarios.class))
      .configurationParameter("junit.jupiter.execution.parallel.enabled", "false")
      .configurationParameter("junit.jupiter.extensions.store.close.autocloseable.enabled", "true")
      .build();

    try (var launcher = LauncherFactory.openSession()) {
      launcher.getLauncher().registerTestExecutionListeners(summary);
      launcher.getLauncher().execute(request);
    }

    assertThat(summary.getSummary().getFailures()).isEmpty();
    assertThat(summary.getSummary().getTestsSucceededCount()).isEqualTo(5);
    assertThat(CoverageProbe.closedScenarios).isEqualTo(5);
    assertThat(CoverageProbe.collectors).isNotEmpty()
      .allSatisfy(collector -> assertThat(collector).isSameAs(CoverageProbe.collectors.getFirst()));
    assertThat(CoverageProbe.reports).hasSize(1);
    assertThat(Files.readString(reportDirectory.resolve("report.html"))).contains("Process test coverage")
      .doesNotContain("{{__REPORT_JSON_PLACEHOLDER__}}");
    var report = com.google.gson.JsonParser.parseString(Files.readString(reportDirectory.resolve("report.json"))).getAsJsonObject();
    assertThat(report.getAsJsonArray("models").size()).isEqualTo(1);
    assertThat(report.getAsJsonArray("models").get(0).getAsJsonObject().get("totalElementCount").getAsInt()).isEqualTo(7);
    var events = CoverageProbe.reports.getFirst();
    assertThat(events).hasSize(5);
    assertThat(events).extracting(event -> event.getExecution().getUniqueId()).doesNotHaveDuplicates();
    assertThat(events).allSatisfy(event -> {
      assertThat(event.getProcessEvent().getType()).isEqualTo(EventType.FLOW_NODE_START);
      assertThat(event.getProcessEvent().getElementDefinitionKey()).isEqualTo("start");
      assertThat(event.getProcessEvent().getProcessModelKey()).isEqualTo("order");
      var execution = event.getExecution();
      switch (execution.getTestMethod().getName()) {
        case "startsOrder" -> assertThat(execution.getTestClasses()).isEqualTo(List.of(OrderScenarios.class));
        case "startsApprovedOrder" -> assertThat(execution.getTestClasses()).isEqualTo(
          List.of(OrderScenarios.class, OrderScenarios.ApprovedOrder.class));
        case "startsOrderWithStock" -> assertThat(execution.getTestClasses()).isEqualTo(
          List.of(OrderScenarios.class, OrderScenarios.ApprovedOrder.class,
            OrderScenarios.ApprovedOrder.WithStock.class));
        case "startsAnotherOrder" -> assertThat(execution.getTestClasses()).isEqualTo(List.of(OtherOrderScenarios.class));
        default -> throw new AssertionError("Unexpected test method: " + execution.getTestMethod());
      }
    });
    // Root-store shutdown has closed the shared collector; closing again must not report twice.
    CoverageProbe.collectors.getFirst().close();
    assertThat(CoverageProbe.reports).hasSize(1);
  }

  @Test
  void skipsModelQueriesAndReportingWhenAdapterEmitsNoEvents() throws Exception {
    var summary = new SummaryGeneratingListener();
    var request = LauncherDiscoveryRequestBuilder.request()
      .selectors(selectClass(UnsupportedScenario.class))
      .configurationParameter("junit.jupiter.execution.parallel.enabled", "false")
      .build();
    try (var launcher = LauncherFactory.openSession()) {
      launcher.getLauncher().registerTestExecutionListeners(summary);
      launcher.getLauncher().execute(request);
    }
    assertThat(summary.getSummary().getFailures()).isEmpty();
    assertThat(summary.getSummary().getTestsSucceededCount()).isEqualTo(1);
    assertThat(NoCoverageProbe.reports).isZero();
    var mocks = MockProcessTestInitializer.lastScenario();
    verify(mocks.queryApi, never()).getProcessModelXml(anyString());
    verify(mocks.context).close();
  }

  public static class NoCoverageProbe implements BeforeAllCallback, AfterEachCallback {
    static int reports;

    @Override
    public void beforeAll(ExtensionContext context) {
      reports = 0;
      context.getRoot().getStore(ExtensionContext.Namespace.create(ProcessTestInitializerExtension.class))
        .computeIfAbsent("coverageCollector", key -> new CoverageCollector(report -> {
          reports++;
          return Unit.INSTANCE;
        }), CoverageCollector.class);
    }

    @Override
    public void afterEach(ExtensionContext context) {
      var store = context.getRoot().getStore(ExtensionContext.Namespace.create(ProcessTestInitializerExtension.class));
      var collector = store.get("coverageCollector", CoverageCollector.class);
      assertThat(collector).isNotNull();
      assertThat(collector.events()).isEmpty();
    }
  }

  @ExtendWith(NoCoverageProbe.class)
  @UseProcessTestInitializer(qualifier = MockProcessTestInitializer.QUALIFIER,
    configuration = "coverage=false")
  static class UnsupportedScenario extends ProcessScenarioTest<
    JavaProcessScenarioTest.JavaActionStage, JavaProcessScenarioTest.JavaAssertStage> {
    @Test
    void startsWithoutCoverage() {
      given().processIsStartedByDefinition("order");
    }
  }

  /** Installs a capturing reporter before the production extension first requests its collector. */
  public static class CoverageProbe implements BeforeAllCallback, AfterEachCallback, AfterAllCallback {
    static final List<List<CoverageCollector.RecordedEvent>> reports = new ArrayList<>();
    static final List<CoverageCollector> collectors = new ArrayList<>();
    static int closedScenarios;
    static Path reportDirectory;

    @Override
    public void beforeAll(ExtensionContext context) {
      var store = context.getRoot().getStore(ExtensionContext.Namespace.create(ProcessTestInitializerExtension.class));
      var collector = store.computeIfAbsent("coverageCollector", key -> new CoverageCollector(events -> {
        assertThat(closedScenarios).isEqualTo(5);
        new CoverageReportWriter(reportDirectory).write(events);
        reports.add(events.getEvents());
        return Unit.INSTANCE;
      }), CoverageCollector.class);
      collectors.add(collector);
      assertThat(reports).isEmpty();
    }

    @Override
    public void afterEach(ExtensionContext context) throws Exception {
      // Probe wraps the production extension, so process context cleanup has already run.
      var mocks = MockProcessTestInitializer.lastScenario();
      var order = inOrder(mocks.queryApi, mocks.context);
      order.verify(mocks.queryApi).getProcessModelXml("order");
      order.verify(mocks.context).close();
      closedScenarios++;
    }

    @Override
    public void afterAll(ExtensionContext context) {
      assertThat(reports).as("class teardown must not finalize run-wide coverage").isEmpty();
    }
  }

  @ExtendWith({CoverageProbe.class, ProcessTestInitializerExtension.class})
  @UseProcessTestInitializer(qualifier = MockProcessTestInitializer.QUALIFIER)
  abstract static class Scenario extends DualScenarioTest<
    JavaProcessScenarioTest.JavaActionStage, JavaProcessScenarioTest.JavaAssertStage>
    implements ProcessTestContextAware {

    @Override
    public void processTestContext(ProcessTestContext context) {
      getScenario().getGivenStage().processTestContext(context);
      getScenario().getThenStage().processTestContext(context);
    }

    void startOrder() {
      given().processIsDeployed("processes/order.bpmn");
      when().processIsStartedByDefinition("order");
      then().processWaitsInElement("validateOrder");
      verify(MockProcessTestInitializer.lastScenario().queryApi, never()).getProcessModelXml(anyString());
    }
  }

  // Static fixtures are selected explicitly by the launcher, not discovered as @Nested tests.
  static class OrderScenarios extends Scenario {
    @Test
    void startsOrder() {
      startOrder();
    }

    @Nested
    class ApprovedOrder extends Scenario {
      @RepeatedTest(2)
      void startsApprovedOrder() {
        startOrder();
      }

      @Nested
      class WithStock extends Scenario {
        @Test
        void startsOrderWithStock() {
          startOrder();
        }
      }
    }
  }

  static class OtherOrderScenarios extends Scenario {
    @Test
    void startsAnotherOrder() {
      startOrder();
    }
  }
}
