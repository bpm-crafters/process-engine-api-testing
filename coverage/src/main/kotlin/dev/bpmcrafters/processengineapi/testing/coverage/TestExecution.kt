package dev.bpmcrafters.processengineapi.testing.coverage

import java.lang.reflect.Method
import java.util.List.copyOf

/** Identity of one invocation, including enclosing classes from outermost to innermost. */
class TestExecution(
  val uniqueId: String,
  testClasses: List<Class<*>>,
  val testMethod: Method,
) {
  val testClasses: List<Class<*>> = copyOf(testClasses)
}
