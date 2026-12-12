# Virtual studio (proposal, not approved yet)

Printmaking becomes a studio you walk through. The image editor is one of its stations.
Reference: [pet-the-cat](https://pet-the-cat.pages.dev/). Borrow: one scene fills the screen, the hand is the cursor, the material answers the gesture, almost no text, sound is optional. Avoid: nothing to make or keep at the end.

## Stations (cyanotype first)
| Station | Gesture | What answers | Sound |
|---|---|---|---|
| Design table | the current editor | film comes out | |
| Darkroom: coat | drag a wide brush over the paper | yellow-green solution, streaks and bare spots where the brush went or missed | brush on paper |
| Darkroom: dry | hang it on the line | wet shine fades | quiet room |
| Window: expose | lay the film on the paper, move it into the sun, decide when to stop | uncovered paper turns from yellow-green to gray-blue | birds, outside |
| Sink: wash | move the paper in the tray | yellow runs into the water, white and blue appear | running water, splashes that follow the hand |
| Line: dry | hang it up | blue deepens | drips |

The result keeps what was done: brush edge, exposure time, how well it was washed. It can be saved as a picture.

## Performance
- The studio is a separate chunk. Opening the editor downloads none of it.
- One station is alive at a time; the others are freed.
- Coating, exposure and washing are small maps (about 512 px) on the GPU; the film's own picture stays sharp on top.
- Nothing is drawn while nothing moves. Sounds load on the first touch, and start muted.
