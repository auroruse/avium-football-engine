// Finds the face in each picture named (scripts/fit-portrait.mjs uses it to fit new portraits; from the Avium Anthology). macOS only: it
// is Apple's own face finder. For every file it prints one line of JSON: the picture's size and the largest face in it,
// measured in pixels from the top left, or no face where it finds none.
//
//   swift scripts/faces.swift <picture> [<picture> ...]
import Foundation
import Vision
import ImageIO

for file in CommandLine.arguments.dropFirst() {
  let url = URL(fileURLWithPath: file)
  var line: [String: Any] = ["file": file]
  if let source = CGImageSourceCreateWithURL(url as CFURL, nil), let image = CGImageSourceCreateImageAtIndex(source, 0, nil) {
    let w = Double(image.width), h = Double(image.height)
    line["w"] = image.width
    line["h"] = image.height
    // landmarks as well (20 Dec 2026): the pupils size a portrait more surely than the face box, which face paint and hair throw off
    let request = VNDetectFaceLandmarksRequest()
    try? VNImageRequestHandler(cgImage: image, options: [:]).perform([request])
    if let face = (request.results ?? []).max(by: { $0.boundingBox.width * $0.boundingBox.height < $1.boundingBox.width * $1.boundingBox.height }) {
      let b = face.boundingBox
      line["face"] = ["x": b.minX * w, "y": (1 - b.maxY) * h, "w": b.width * w, "h": b.height * h]
      let size = CGSize(width: w, height: h)
      if let l = face.landmarks?.leftPupil?.pointsInImage(imageSize: size).first, let r = face.landmarks?.rightPupil?.pointsInImage(imageSize: size).first {
        line["eyes"] = ["lx": Double(l.x), "ly": h - Double(l.y), "rx": Double(r.x), "ry": h - Double(r.y)]
      }
    }
  }
  if let data = try? JSONSerialization.data(withJSONObject: line), let text = String(data: data, encoding: .utf8) { print(text) }
}
