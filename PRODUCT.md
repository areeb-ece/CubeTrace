# Cube Trace: the product and its design rules

For people learning to solve a cube with the beginner method or CFOP. It shows what an
algorithm does to one piece at a time, asks where the piece will go, and sends you back to
your own cube.

## The idea

**One piece, one thread.** Every case opens already following one piece. Its path is a
single line: on the cube, the piece's last hop; in the strip, the whole journey. Every
frame holds the cube the same way, so the line between frames is level and bends only
where a move carries the piece.

The look is a wordless craft leaflet: a matte grey stage, line-drawn cubes, and no colour
except on the pieces that matter.

## Rules

1. **An element stays only if you can name the decision or action it supports on that
   screen, at that moment.** A fact is shown once, where it's used.
2. **One screen.** A case is a road of four rungs: Watch, With a hint, From memory, On your
   cube. Any rung can be opened at any time. Settings wait in Options, never beside the cube.
3. **Two views at most:** one on the stage, one beside it. On a phone the second is a
   thumbnail.
4. **The interface has no colour.** Only stickers do. Emphasis is ink, weight and size.
5. **Cut marks are the second cue for colour**, on for everybody and in every picture.
   Yellow is plain and white has a dot; green one bar, blue two; orange one slash, red two
   crossed. Grey stickers have none.
6. **One mark, one meaning.** Marks on the cube are white in a dark casing and arrows are
   ink. At most four kinds show at once.

   | Mark | Meaning |
   | --- | --- |
   | Closed outline and a bead | Following |
   | Line from an open ring to the bead | Where it just went |
   | Dashed outline | Its home |
   | Small stickers | Solved, but moved away for now |
   | Solid arrow, lifted layer | Turning now |
   | Hollow arrow, hairline gap | Next turn |
   | Two arrowheads | Half turn |
   | Four corners | Pointing, or your answer |

7. **The open frame is the move the sentence is about:** the one just made, turning now, or
   being asked. Never the next one.
8. **No scores.** A right answer fills in its frame; a wrong one is marked to try again and
   explains itself.
9. **Nothing moves by itself and nothing loops.** With reduced motion every turn jumps, and
   the thread still joins before and after.
10. **When space runs out**, brackets go first, then frame drawings, then the view beside.
    The cube, the sentence, the letters and Next never go.

One font, Zen Maru Gothic in two weights, self-hosted. Notation needs no second one.
