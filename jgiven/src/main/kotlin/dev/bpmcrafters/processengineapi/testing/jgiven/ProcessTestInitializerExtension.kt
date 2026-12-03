package dev.bpmcrafters.processengineapi.testing.jgiven

import dev.bpmcrafters.processengineapi.testing.api.ProcessTestContext
import dev.bpmcrafters.processengineapi.testing.bootstrap.ProcessTestInitializationRequest
import dev.bpmcrafters.processengineapi.testing.bootstrap.ProcessTestInitializerResolver
import dev.bpmcrafters.processengineapi.testing.coverage.CoverageCollector
import dev.bpmcrafters.processengineapi.testing.coverage.TestExecution
import org.junit.jupiter.api.extension.AfterEachCallback
import org.junit.jupiter.api.extension.BeforeAllCallback
import org.junit.jupiter.api.extension.BeforeEachCallback
import org.junit.jupiter.api.extension.ExtensionContext
import org.junit.jupiter.api.extension.ExtensionContext.Namespace

/**
 * JUnit extension that creates a context before, and closes it after, each process-test scenario.
 */
class ProcessTestInitializerExtension : BeforeEachCallback, AfterEachCallback, BeforeAllCallback {

  companion object {
    private val NAMESPACE: Namespace = Namespace.create(ProcessTestInitializerExtension::class.java)
    private const val COVERAGE_COLLECTOR = "coverageCollector"
  }

  override fun beforeAll(context: ExtensionContext) {
    coverageCollector(context)
  }

  private fun coverageCollector(context: ExtensionContext): CoverageCollector =
    requireNotNull(context.root.getStore(NAMESPACE).computeIfAbsent(
      COVERAGE_COLLECTOR, { CoverageCollector() }, CoverageCollector::class.java,
    ))

  override fun beforeEach(context: ExtensionContext) {
    val testInstance = context.requiredTestInstances.findInstance(ProcessTestContextAware::class.java).orElseThrow {
      IllegalArgumentException("Expected a test instance implementing ${ProcessTestContextAware::class.java.name}.")
    }
    val collector = coverageCollector(context).forExecution(
      TestExecution(context.uniqueId,
        context.enclosingTestClasses + context.requiredTestClass, context.requiredTestMethod)
    )
    val initializer = ProcessTestInitializerResolver.resolve(context.requiredTestClass)
    val processTestContext = initializer.initialize(
      ProcessTestInitializationRequest(
        testClass = context.requiredTestClass,
        eventCollector = collector,
        configuration = ProcessTestInitializerResolver.configuration(context.requiredTestClass),
      )
    )

    context.getStore(NAMESPACE).put(context.uniqueId, processTestContext)
    testInstance.processTestContext(processTestContext)
  }

  override fun afterEach(context: ExtensionContext) {
    context.getStore(NAMESPACE)
      .remove(context.uniqueId, ProcessTestContext::class.java)
      ?.use { processTestContext ->
        coverageCollector(context).collectModels(context.uniqueId, processTestContext.query())
      }
  }
}
