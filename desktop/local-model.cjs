const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { pipeline } = require('node:stream/promises');
const { createHash, randomUUID } = require('node:crypto');
const { join } = require('node:path');
const { promisify } = require('node:util');
const run = promisify(require('node:child_process').execFile);

// Release assets are deliberately pinned, including the exact model snapshots.
const models = {
  quick: {
    file:'quick.gguf', size:1117320736, hash:'6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e',
    url:'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf',
  },
  plan: {
    file:'plan.gguf', size:2740937888, hash:'00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4',
    url:'https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf',
  },
  twil: { size:5347917568, hash:'17bda82d2608ca61b6aca48394f212349ef1515d0d9a2e6edee06619152faa0e' },
};
const builds = {
  'linux-x64':['ubuntu-x64.tar.gz',23947989,'9dfd06783e12d2d03db426fa77497f380acea847b8b3ce1c24b9d6b11b401e9b'],
  'win32-x64':['win-cpu-x64.zip',25741203,'5d91f747a77f5418ba825ec7f6b7a51c31fdbada720a51ad6ba3c3982525fbef'],
  'darwin-arm64':['macos-arm64.tar.gz',17281988,'2aabc6be47f7287c30c734c6af2118a765b8e1db17bde84af3a34c134561d84b'],
  'darwin-x64':['macos-x64.tar.gz',12864698,'bae9cd399cb4d676a85c736edbc7c0ef4e186a5be615efd0b8d17bdaaff04b86'],
};
const [suffix,size,hash] = builds[process.platform+'-'+process.arch] || [];
const runtime = {file:'llama-b13171-'+suffix,size,hash,url:'https://github.com/ggml-org/llama.cpp/releases/download/b13171/llama-b13171-bin-'+suffix};
const windows = process.platform==='win32';
const tar = windows ? join(process.env.SystemRoot,'System32','tar.exe') : '/usr/bin/tar';

async function validSize(path, asset) {
  if (!path) return false;
  const stat = await fs.lstat(path).catch(()=>null);
  return stat?.isFile() && stat.size===asset.size;
}

async function verify(path, asset, signal) {
  if (!await validSize(path,asset)) throw Error('File size mismatch. Select a supported file or download it again.');
  const digest=createHash('sha256');
  for await (const chunk of createReadStream(path,{signal,highWaterMark:1024*1024})) digest.update(chunk);
  if (digest.digest('hex')!==asset.hash) throw Error('SHA-256 mismatch. File blocked. Remove it and download again.');
}

async function download(dir, asset, signal, progress) {
  const dest=join(dir,asset.file);
  const temp=join(dir,randomUUID()+'.part');
  let url=asset.url;
  try {
    for (let i=0;i<6;i++) {
      const {protocol,hostname,port}=new URL(url);
      if (protocol!=='https:' || port || !/^(?:github\.com|release-assets\.githubusercontent\.com|(?:[a-z\d-]+\.)*(?:huggingface\.co|hf\.co))$/.test(hostname))
        throw Error('Unrecognized download host.');
      const response=await fetch(url,{signal,redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer'});
      if ([301,302,303,307,308].includes(response.status)) {
        await response.body?.cancel();
        url=new URL(response.headers.get('location'),url).href;
        continue;
      }
      if (response.status!==200) throw Error('Download unavailable.');
      let received=0, last=-1;
      const digest=createHash('sha256');
      // Finish opening and closing the file before cleanup, even on early rejection.
      const file = await fs.open(temp, 'wx', 0o600);
      try {
        await pipeline(response.body, async function* (stream) {
          for await (const chunk of stream) {
            received += chunk.length;
            if (received > asset.size) throw Error('Unexpected download size.');
            digest.update(chunk);
            const percent = Math.floor(received * 100 / asset.size);
            if (percent !== last) progress((asset === runtime ? 'Engine' : 'Model') + ' · ' + percent + '%');
            last = percent;
            yield chunk;
          }
        }, file.createWriteStream(), { signal });
      } finally {
        await file.close();
      }
      if (received!==asset.size || digest.digest('hex')!==asset.hash) throw Error('Download failed verification.');
      signal.throwIfAborted();
      await fs.rename(temp,dest);
      return;
    }
    throw Error('Too many redirects.');
  } finally {
    await fs.rm(temp,{force:true});
  }
}

// Best effort recovery if the host lost power during inference or a download.
async function clearInterrupted(dir) {
  const folder=await fs.lstat(dir).catch(()=>null);
  if (!folder?.isDirectory()) return;
  for (const name of await fs.readdir(dir)) {
    if (/^(?:run-[a-zA-Z0-9]{6}|[a-f0-9-]{36}\.part)$/.test(name)) {
      await fs.rm(join(dir,name),{recursive:true,force:true});
    }
  }
}

function localModels(dir, chooseFile, progress) {
  const selected={};
  const archive=join(dir,runtime.file);
  const pathFor = mode => selected[mode] || (models[mode].file && join(dir,models[mode].file));
  async function status(mode) {
    return {ready:Boolean(await validSize(pathFor(mode),models[mode])),engine:Boolean(await validSize(archive,runtime)),local:Boolean(selected[mode])};
  }
  async function setup(action,mode,signal) {
    if (!suffix) throw Error('AI is unavailable for this system.');
    const asset=models[mode];
    await fs.mkdir(dir,{recursive:true,mode:0o700});
    if (action==='choose') {
      const file=await chooseFile();
      if (file) {
        progress('Verifying local file…');
        await verify(file,asset,signal);
        signal.throwIfAborted();
        selected[mode]=file;
      }
    } else if (action==='remove') {
      if (selected[mode]) delete selected[mode];
      else if (asset.file) await fs.rm(pathFor(mode),{force:true});
    } else if (action==='download') {
      const {ready,engine}=await status(mode);
      if (!engine) await download(dir,runtime,signal,progress);
      if (!ready && asset.url) await download(dir,asset,signal,progress);
    }
    return status(mode);
  }
  async function infer(mode,request,signal) {
    const file=pathFor(mode);
    progress('Checking engine and model…');
    if (!await validSize(archive,runtime)) throw Error('Download the local engine first.');
    if (!await validSize(file,models[mode])) throw Error('Choose a verified file or download the model first.');
    const work=await fs.mkdtemp(join(dir,'run-'));
    try {
      // Only unpack a verified archive into a fresh private directory. No shell,
      // listening socket, tool execution, or prompts in command-line arguments.
      const opts={cwd:work,windowsHide:true,signal,timeout:180000,maxBuffer:256*1024,
        env:{PATH:windows ? join(process.env.SystemRoot,'System32') : '/usr/bin:/bin',
          ...(windows?{SystemRoot:process.env.SystemRoot}:{}), HOME:work,TEMP:work,TMP:work,TMPDIR:work,LANG:'en_US.UTF-8'}};
      const copy=join(work,runtime.file);
      await fs.copyFile(archive,copy);
      try { await verify(copy,runtime,signal); }
      catch (error) {
        if (!signal.aborted) await fs.rm(archive,{force:true});
        throw error;
      }
      await run(tar,['-xf',copy],opts);
      await verify(file,models[mode],signal);
      signal.throwIfAborted();
      const exe=windows ? join(work,'llama-completion.exe') : join(work,'llama-b13171','llama-completion');
      const prompt=join(work,'input.txt');
      await fs.writeFile(prompt,request.prompt,{mode:0o600,flag:'wx'});
      progress(mode==='quick'?'Reading your request…':'Working through your plan…');
      const {stdout}=await run(exe,['-m',file,'--offline','-cnv','--jinja','-st','--reasoning','off',
        '--no-display-prompt','--simple-io','--no-warmup','--no-escape','-c','8192','-n','1600','--temp','0',
        '-j',JSON.stringify(request.schema),'-f',prompt],opts);
      try {return JSON.parse(stdout.replace(/\s*\[end of text\]\s*$/,''));}
      catch {throw Error('Incomplete model response. Try a shorter request.');}
    } finally {
      await fs.rm(work,{recursive:true,force:true,maxRetries:3});
    }
  }
  return {status,setup,infer};
}
module.exports={clearInterrupted,localModels,models,runtime,verify,download};
