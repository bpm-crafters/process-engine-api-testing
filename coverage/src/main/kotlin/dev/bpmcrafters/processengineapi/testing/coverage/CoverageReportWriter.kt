package dev.bpmcrafters.processengineapi.testing.coverage

import com.google.gson.GsonBuilder
import java.nio.file.Files
import java.nio.file.Path

/** Writes an offline report with embedded frontend assets and a separate machine-readable JSON file. */
class CoverageReportWriter(
  private val outputDirectory: Path = Path.of(System.getProperty(OUTPUT_DIRECTORY_PROPERTY, "target/process-test-coverage")),
) {
  companion object {
    const val OUTPUT_DIRECTORY_PROPERTY = "process-engine-api-testing.coverage.output-directory"
    private const val TEMPLATE = "META-INF/process-engine-api-testing/coverage/index.html"
    private const val PLACEHOLDER = "{{__REPORT_JSON_PLACEHOLDER__}}"
  }

  /** The schema mirrors the viewer's model → class hierarchy → invocation navigation. */
  fun toJson(report: CoverageReport): String {
    val events = report.events.groupBy { it.execution.uniqueId }
    val suites = report.executions.groupBy { execution -> execution.testClasses.map { it.name } }
      .map { (classes, executions) ->
        mapOf(
          "id" to classes.joinToString("/"),
          "name" to executions.first().testClasses.joinToString(" → ") { it.simpleName },
          "testClasses" to classes,
          "runs" to executions.map { execution ->
            val invocation = Regex("\\[test-template-invocation:#(\\d+)]").find(execution.uniqueId)?.groupValues?.get(1)
            mapOf(
              "id" to execution.uniqueId,
              "name" to execution.testMethod.name + (invocation?.let { " (invocation $it)" } ?: ""),
              "method" to execution.testMethod.toGenericString(),
              "events" to events[execution.uniqueId].orEmpty().map { it.processEvent },
            )
          },
        )
      }
    val models = report.models.map { model ->
      mapOf(
        "key" to model.key, "xml" to model.xml,
        "flowNodeIds" to model.flowNodeIds, "sequenceFlowIds" to model.sequenceFlowIds,
        "totalElementCount" to model.totalElementCount,
      )
    }
    val missing = report.events.map { it.processEvent.processModelKey }.distinct()
      .filter { key -> report.models.none { it.key == key } }
    return GsonBuilder().setPrettyPrinting().create().toJson(
      mapOf("schemaVersion" to 1, "suites" to suites, "models" to models, "missingModels" to missing)
    )
  }

  fun write(report: CoverageReport) {
    val json = toJson(report)
    val template = requireNotNull(javaClass.classLoader.getResourceAsStream(TEMPLATE)) {
      "Coverage frontend is missing. Build the coverage module with Maven to package the report template."
    }.bufferedReader(Charsets.UTF_8).use { it.readText() }
    check(template.contains(PLACEHOLDER)) { "Coverage frontend template has no report placeholder." }
    // JSON lives in a script data element: prevent an XML label from ending that element.
    val embeddedJson = json.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")
    Files.createDirectories(outputDirectory)
    Files.writeString(outputDirectory.resolve("report.json"), json)
    Files.writeString(outputDirectory.resolve("report.html"), template.replace(PLACEHOLDER, embeddedJson))
    requireNotNull(javaClass.classLoader.getResourceAsStream("META-INF/process-engine-api-testing/coverage/THIRD-PARTY-NOTICES.txt"))
      .use { Files.copy(it, outputDirectory.resolve("THIRD-PARTY-NOTICES.txt"), java.nio.file.StandardCopyOption.REPLACE_EXISTING) }
  }
}
