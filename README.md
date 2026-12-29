# MineFamily (original wolf-family add-on for Bedrock 26.71.x)

## Install
1. Push to GitHub, run Actions, download the `MineFamily` artifact.
2. Remove the old Moonpaw packs. Import `MineFamily.mcaddon` and enable both packs.
3. Import `MineFamily-arm64-v8a.levipack` in LeviLauncher (required for the buttons).

## Buttons (arrange them in LeviLauncher's HUD editor)
Pups, Mama, Den, Order (aim first; throws while carrying), Carry (again to put down), Stay, Sleep.
Sneak + interact with a family member for feed, play, rename and new pup (max 20).

A button press types hotbar keys 8, 9, then 1-7; the script reads that and restores your slot.
To test the script without the buttons: `/scriptevent minefamily:do 2`.

## Rebuild models
`python tools/convert.py <folder with extracted zips> addon/RP` (add `--flip-v` if textures look upside down).

## Credits and limits
The 3D models and textures were supplied by the project owner. Check you have the right to share them before publishing.
The native mod provides the HUD buttons; gameplay is in the add-on.
