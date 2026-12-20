import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getDb } from '../../db.mjs';
import { loadEnvFiles } from '../../env.mjs';
import {
  curateTopicLectures,
  getCuratedCatalog,
  indexVideosInRag,
  upsertYouTubeVideos,
} from '../../services/youtube.mjs';
import { loadRoadmapCatalog } from '../../services/roadmap.mjs';

function parseArgs(argv = process.argv.slice(2)) {
  const opts = {
    exam: 'all',
    subject: '',
    topic: '',
    clear: false,
    dryRun: false,
    indexRag: true,
    limit: null,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--clear' || arg === '-c') opts.clear = true;
    else if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--no-rag') opts.indexRag = false;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--exam' && argv[i + 1]) opts.exam = argv[++i];
    else if (arg.startsWith('--exam=')) opts.exam = arg.split('=')[1];
    else if (arg === '--subject' && argv[i + 1]) opts.subject = argv[++i];
    else if (arg.startsWith('--subject=')) opts.subject = arg.split('=')[1];
    else if (arg === '--topic' && argv[i + 1]) opts.topic = argv[++i];
    else if (arg.startsWith('--topic=')) opts.topic = arg.split('=')[1];
    else if (arg === '--limit' && argv[i + 1]) {
      opts.limit = Number.parseInt(argv[++i], 10) || null;
    } else if (arg.startsWith('--limit=')) {
      opts.limit = Number.parseInt(arg.split('=')[1], 10) || null;
    }
  }
  return opts;
}

async function main() {
  loadEnvFiles();
  const opts = parseArgs();

  if (opts.help) {
    console.log(`
TechnoEdu YouTube Lecture Fetch & Curation Pipeline
Usage:
  npm run youtube:fetch -- --exam=all --clear
  npm run youtube:fetch -- --exam=jee-main --subject=physics --topic=thermodynamics
Options:
  --exam=<id|all>       Target exam roadmap ID (default: all)
  --subject=<slug>      Optional subject filter
  --topic=<slug>        Optional topic filter
  --clear               Clear existing youtube_videos rows before populating
  --dry-run             Preview fetched/curated videos without writing to SQLite
  --no-rag              Skip indexing video transcripts into RAG chunks
  --limit=<n>           Limit number of topics processed
`);
    process.exit(0);
  }

  const db = getDb();

  if (opts.clear && !opts.dryRun) {
    db.exec('DELETE FROM youtube_videos;');
    console.log('[YouTube Fetch] Cleared existing youtube_videos table.');
  }

  const catalog = loadRoadmapCatalog(db);
  const targets = [];

  for (const roadmap of Object.values(catalog)) {
    if (opts.exam !== 'all' && roadmap.examId !== opts.exam) continue;
    for (const node of roadmap.nodes) {
      if (opts.subject) {
        const subMatch = `${node.subjectId || ''} ${node.topic || ''} ${node.title}`.toLowerCase();
        if (!subMatch.includes(opts.subject.toLowerCase())) continue;
      }
      if (opts.topic) {
        const topMatch = `${node.topic || ''} ${node.title}`.toLowerCase();
        if (!topMatch.includes(opts.topic.toLowerCase())) continue;
      }
      targets.push({
        exam: roadmap.examId,
        subject: node.subjectId || opts.subject || '',
        topic: node.topic || node.title,
        nodeId: node.id,
      });
    }
  }

  // If a custom topic like --exam=jee-main --subject=physics --topic=thermodynamics
  // wasn't explicitly listed as a separate node title, still curate for that target!
  if (opts.topic && targets.length === 0) {
    targets.push({
      exam: opts.exam === 'all' ? 'jee-main' : opts.exam,
      subject: opts.subject,
      topic: opts.topic,
      nodeId: opts.exam !== 'all' && opts.subject ? `${opts.exam}-${opts.subject}-${opts.topic}` : `${opts.topic}-node`,
    });
  } else if (opts.topic && opts.exam !== 'all') {
    targets.push({
      exam: opts.exam,
      subject: opts.subject,
      topic: opts.topic,
      nodeId: `${opts.exam.split('-')[0]}-${(opts.subject || 'gen').slice(0, 3)}-${opts.topic}`,
    });
  }

  const slicedTargets = opts.limit ? targets.slice(0, opts.limit) : targets;
  const collected = [];

  for (const t of slicedTargets) {
    const videos = await curateTopicLectures({
      exam: t.exam,
      subject: t.subject,
      topic: t.topic,
      nodeId: t.nodeId,
      maxVideos: 5,
    });
    collected.push(...videos);
    console.log(
      `[YouTube Fetch] ${t.exam} | ${t.subject || 'core'} | ${t.topic} -> ${videos.length} lectures`
    );
  }

  // When running full sync (--exam=all without narrow topic filter), also include full curated catalog
  if (opts.exam === 'all' && !opts.subject && !opts.topic) {
    collected.push(...getCuratedCatalog());
  }

  if (opts.dryRun) {
    const uniqueIds = new Set(collected.map((v) => v.id));
    console.log(`[YouTube Fetch] Dry run complete. Unique videos: ${uniqueIds.size}`);
    return;
  }

  const summary = upsertYouTubeVideos(db, collected);
  console.log(
    `[YouTube Fetch] Stored ${summary.totalProcessed} videos (${summary.inserted} inserted, ${summary.updated} updated).`
  );

  if (opts.indexRag) {
    const ragRes = await indexVideosInRag(db);
    console.log(`[YouTube Fetch] Indexed ${ragRes.indexed} video lectures into RAG chunks.`);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err) => {
    console.error('[YouTube Fetch] Fatal error:', err);
    process.exit(1);
  });
}
