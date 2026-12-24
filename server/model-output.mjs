// Protocol guard for both adapters. It does not attempt to judge the model's reasoning.
export function allowedOutput(value) {
  const text = typeof value === "string" ? value : JSON.stringify(value)
  return typeof text === "string" && text.length > 0 && text.length <= 16384 &&
    !/<\/?(?:think|analysis|tool_call)|<\||^analysis:/i.test(text)
}
