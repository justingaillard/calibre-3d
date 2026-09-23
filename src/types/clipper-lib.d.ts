declare module 'clipper-lib' {
  export interface IntPoint {
    X: number
    Y: number
  }
  export type Path = IntPoint[]
  export type Paths = Path[]
  const ClipperLib: {
    Clipper: {
      new (initOptions?: number): {
        AddPaths(paths: Paths, polyType: number, closed: boolean): boolean
        Execute(clipType: number, solution: Paths, subjFill: number, clipFill: number): boolean
      }
      Area(path: Path): number
    }
    ClipperOffset: {
      new (miterLimit?: number, arcTolerance?: number): {
        AddPaths(paths: Paths, joinType: number, endType: number): void
        Execute(solution: Paths, delta: number): void
      }
    }
    ClipType: { ctIntersection: number; ctUnion: number; ctDifference: number; ctXor: number }
    PolyType: { ptSubject: number; ptClip: number }
    PolyFillType: { pftEvenOdd: number; pftNonZero: number; pftPositive: number; pftNegative: number }
    JoinType: { jtSquare: number; jtRound: number; jtMiter: number }
    EndType: { etOpenSquare: number; etOpenRound: number; etOpenButt: number; etClosedLine: number; etClosedPolygon: number }
  }
  export default ClipperLib
}
