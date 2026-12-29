# The Great Divide

A single-player exploration game in a fictional Rocky Mountain valley inspired by Wyoming and Alberta. Follow the shore and mountain trails on foot or horseback. Find all four landmarks to complete the field journal. Two cave entrances are marked on the field map. Swim in Willow Lake or climb the ridges on foot. Discoveries are saved in the browser.

Run the game from this directory with Python 3:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [The Great Divide](http://127.0.0.1:8000). The game uses Three.js with WebGL 2 and bundles the engine and assets locally. Open the URL with `?play=1` to go directly to the valley.

Open **Graphics** to select Auto, Low, Medium, or High. Auto responds to sustained frame times by changing 3D resolution first. If needed, it then reduces distant vegetation, shadow resolution, and lake reflection cost. It remembers a stable setting for displays of similar size. Run the quality checks with `node --test tests/graphics.test.mjs`.

| Input | Action |
| --- | --- |
| W, A, S, D | Walk |
| Shift | Run or gallop |
| Mouse or drag | Look around |
| Up, Down / Left, Right | Walk / turn |
| E | Mount or dismount |
| C / Space | Dive / surface while swimming |
| W uphill | Climb steep mountain faces |
| M | Field map |
| J | Field journal |
| Esc | Close a panel or release the mouse |

On touchscreens, use the on-screen arrows to move, drag the view to look, and tap **Mount horse** to ride. The dive and surface buttons appear while swimming.

The horse and moose are animated GLB assets in `assets/models`. They can be imported into Blender or regenerated from the included source with `node tools/build-animals.mjs`.


## Lake and coast

Moonreed Grotto opens in the underwater wall of Willow Lake. Follow the reeds and crystals into the grotto, then swim back out through the entrance to surface. From Glacier Inlet, open the **Mountain route** chart. Take the green trail through Fernstone Gap to the west cove, or follow the gold trail over Saltwind Pass to Tideglass Bay. Glowflies appear in Fern Hollow at dusk. Wolves roam the slopes farther along the gap. Look for glowing plankton in both coves after dark. The **Tideglass Bay** chart marks Coral Garden just offshore. Outer reefs run along the coast, and the open-water current sends swimmers back toward land. The in-game clock starts in late afternoon and runs through a full day about every 18 minutes of play.

## Camp story

Recover the survey hammer, rest in the rock refuge, and light the first fire. Press **F** near a resource, animal, or work site. During a task, hit **F** when the moving marker crosses the highlighted band. **I** opens the pack, and the objective card opens the story checklist.

Use the workbench to craft the rock pick, hatchet, clay spade, saddle, and pail. Mark a building plan at the workbench, then visit its plot to complete each stage with materials from the pack. The build order goes from the refuge fire to a brush shelter, a clay oven, a clay-plastered hut, and a six-stage log cabin. Gather clay while diving in the lake shallows. The oven uses wood to roast roots or fire bricks.

Offer sweet willow to Juniper twice, fit the saddle, and press **E** nearby to mount. Offer sweet willow to Alder twice before approaching Willow. Alder chases players who enter her space too soon. Earn Willow’s trust with two offerings and collect her milk with a pail. Press **F** near Willow while mounted to lead her back to the campfire. Rest inside the finished cabin to complete the story.

Successful work hits and crafting use energy. The game shows the cost at the task or recipe. Rest at camp or eat food from the pack to recover. Each resource patch gives one haul, then replenishes nearby after a short delay. From 8 PM to 6 AM, rest in the rock refuge or a finished shelter to sleep until dawn. Staying up through the night can cap energy at 75% until you sleep. Abandoned tack can be salvaged once.

Craft a rod at the workbench and fish at the marked banks in Willow Lake and Tideglass Bay. Hook and reel in a fish with three timed hits, then cook the catch in the clay oven. After lighting the campfire, plant wild roots and strawberries at the garden beds. Water them with a wooden pail, then harvest carrots and strawberries after three minutes.
