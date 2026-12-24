// Preloaded (via NODE_OPTIONS) by scripts/next-fat32.cjs.
//
// On a FAT32 drive there are no symlinks, and Node's readlink on an ordinary file or folder there
// fails with EISDIR. On NTFS the same call fails with EINVAL ("not a link"), which webpack and
// other tools expect and ignore; EISDIR they treat as fatal. This turns EISDIR from readlink into
// EINVAL so those tools behave as they do on NTFS. Nothing else about fs is changed.

const fs = require("fs");

function toEinval(err) {
  if (err && err.code === "EISDIR") {
    err.code = "EINVAL";
    err.errno = -4071;
  }
  return err;
}

const readlinkSync = fs.readlinkSync;
fs.readlinkSync = function (...args) {
  try {
    return readlinkSync.apply(this, args);
  } catch (err) {
    throw toEinval(err);
  }
};

const readlink = fs.readlink;
fs.readlink = function (...args) {
  const cb = args[args.length - 1];
  if (typeof cb === "function") {
    args[args.length - 1] = (err, ...rest) => cb(toEinval(err), ...rest);
  }
  return readlink.apply(this, args);
};

const promisesReadlink = fs.promises.readlink;
fs.promises.readlink = function (...args) {
  return promisesReadlink.apply(this, args).catch((err) => {
    throw toEinval(err);
  });
};
