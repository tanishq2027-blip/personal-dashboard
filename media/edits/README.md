# Edits

Drop your edited videos in this folder (mp4 or webm work best in browsers).

Then list each one in `script.js` under `const EDITS = [...]` near the top:

```js
const EDITS = [
  { title: 'Night Drive', src: 'media/edits/night-drive.mp4' },
  { title: 'Summer Reel', src: 'media/edits/summer-reel.webm' },
];
```

`title` is what shows in the list inside the Editing section. `src` is the file path.
An optional `poster: 'media/edits/thumb.jpg'` shows a still before playback.
