// Lifts the subject off its background, as Photos and Canva do: Apple's own foreground-instance mask (macOS 14 or later), with
// every person or figure found in the picture kept. For each <in> <out> pair it writes the picture as a PNG with the
// background transparent (the mask's edge is soft; scripts/fit-portrait.mjs tightens it) and prints one line of JSON.
//
//   swift scripts/cutout.swift <in.png> <out.png> [<in.png> <out.png> ...]
import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let args = Array(CommandLine.arguments.dropFirst())
let ci = CIContext()
var i = 0
while i + 1 < args.count {
  let input = args[i], output = args[i + 1]; i += 2
  var line: [String: Any] = ["file": input]
  defer { if let d = try? JSONSerialization.data(withJSONObject: line), let t = String(data: d, encoding: .utf8) { print(t) } }
  guard let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: input) as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else { line["error"] = "unreadable"; continue }
  let request = VNGenerateForegroundInstanceMaskRequest()
  let handler = VNImageRequestHandler(cgImage: image, options: [:])
  do { try handler.perform([request]) } catch { line["error"] = "\(error)"; continue }
  guard let result = request.results?.first, !result.allInstances.isEmpty else { line["error"] = "no subject"; continue }
  line["subjects"] = result.allInstances.count
  guard let buffer = try? result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: false) else { line["error"] = "no mask"; continue }
  let out = CIImage(cvPixelBuffer: buffer)
  guard let cg = ci.createCGImage(out, from: out.extent), let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: output) as CFURL, UTType.png.identifier as CFString, 1, nil) else { line["error"] = "unwritable"; continue }
  CGImageDestinationAddImage(dest, cg, nil)
  line["ok"] = CGImageDestinationFinalize(dest)
}
