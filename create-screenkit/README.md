# create-screenkit

Start a new [ScreenKit](https://github.com/chrvasile/ScreenKit) project: prototype mobile apps inside realistic iPhone, Android, and iPhone Duo shells.

```bash
npx create-screenkit my-prototype
```

This makes a folder called `my-prototype`, puts a fresh copy of ScreenKit in it, and installs what it needs. Then start it:

```bash
cd my-prototype
npm run dev
```

You need [Node.js](https://nodejs.org) 20 or newer.

## Good to know

- It only creates new projects. If the folder already has files in it, it stops and changes nothing.
- To use the empty folder you're already in, run `npx create-screenkit .`
- Add `--no-install` to create the files without installing anything.
- While installing, ScreenKit downloads Apple's iPhone Duo 3D model (about 8 MB) from apple.com. The model belongs to Apple and is not part of this package. If the download fails, everything still works, with a flat iPhone Duo.

## License

[MIT](https://github.com/chrvasile/ScreenKit/blob/main/LICENSE)
