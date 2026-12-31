import {
  exportBrandLogo,
  exportSlideLogo,
  importBrandLogo,
  importSlideLogo,
} from '../utils/slide-logo.js';
import { exportSlideReference, importSlideReference } from '../utils/slide-reference.js';
/**
 * Biblioteca de projetos (multi-doc): abrir, criar, duplicar, apagar, renomear,
 * exportar/importar JSON. Extraído do App (~125 linhas de handlers).
 * A lista vive em `library` (localStorage) e o doc ativo no histórico de undo.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { mkLibEntry } from '../utils/landing-gate.js';
import { DEFAULT_DOC, DEFAULT_BRAND, ensureDocShape, mkSlide } from '../utils/doc-schema.js';
import { hydrateBrandTextColors } from '../utils/brand-helpers.js';
import { normalizeBrandTone } from '../utils/brand-tone.js';
import { migrateDoc } from '../utils/schema-migration.js';
import { trackEvent } from '../utils/telemetry.js';
import { downloadBlob } from '../utils/export-helpers.js';
import { imagemComoDataUrl, guardarImagemDoSlide } from '../utils/image-store.js';
import { projectContentSnapshot } from '../utils/project-content-snapshot.js';
import { detachLegacyTeamShareCopies, detachTeamShareMetadata } from '../utils/team-share-metadata.js';
import { exportProjectReferences, migrateProjectReferences } from '../utils/style-kit-storage.js';
import { uid } from '../utils/doc-schema.js';
import { readInitialShellView } from '../utils/storage.js';
import { SK } from '../utils/storage.js';
import { lsSet } from '../utils/storage.js';
import { designAddedSlides } from '../utils/social-visual-composition.js';
import { BASE_CAROUSEL_VISUAL_PRESET_ID, VISUAL_PRESETS, getSlideOverridesForPreset } from '../styles/visual-presets.jsx';
import { presentationDocPatch } from '../utils/presentation.js';
import {
  applyCarouselVisualPresetToDoc,
  applyPresentationVisualPresetToDoc,
} from '../utils/presentation-state.js';
import {
  DEFAULT_PRESENTATION_VISUAL_PRESET_ID,
  PRESENTATION_VISUAL_PRESETS,
} from '../styles/presentation-presets.jsx';
import {
  createLibraryFolder,
  mergeImportedFolders,
  normalizeLibraryEntry,
  removeLibraryFolder,
  renameLibraryFolder,
  setEntryFolder,
  setEntryPublicationDate,
} from '../utils/library-organizer.js';
import { cloneBrandStyleKit } from '../utils/brand-context.js';
import { normalizeStyleKit } from '../utils/style-kit.js';
import { rememberDeletedProjectIds } from '../utils/project-deletions.js';
import { readBackupEntries } from '../utils/backup-import.js';

export const INVALID_BACKUP_MESSAGE = 'Arquivo inválido ou corrompido. Verifique se é um backup exportado pelo Moont.';
export function reportInvalidBackup(toast) {
  toast?.(INVALID_BACKUP_MESSAGE, 'error', 6500);
}

/**
 * Compara apenas o conteúdo persistente do documento. URLs `blob:` e cópias
 * inline que já vivem no IndexedDB não representam uma edição do usuário.
 */
export function samePersistedDocument(left, right) {
  if (left === right) return true;
  const clean = (doc) => projectContentSnapshot([{ doc }])?.[0]?.doc ?? doc;
  try {
    return JSON.stringify(clean(left)) === JSON.stringify(clean(right));
  } catch {
    return false;
  }
}

/**
 * Monta um documento novo sem perder a identidade que veio no seed.
 * Mantida pura e exportada para cobrir a herança de séries por teste unitário.
 * Sem styleKit no seed → herda o contexto da marca (fallbackBrand.styleKit).
 */
export function buildSeededLibraryDoc(seedDoc = null, fallbackBrand = DEFAULT_BRAND) {
  const seeded = seedDoc && typeof seedDoc === 'object' ? seedDoc : {};
  const sourceBrand = seeded.brand && typeof seeded.brand === 'object'
    ? seeded.brand
    : fallbackBrand;
  const hydratedBrand = hydrateBrandTextColors({
    ...DEFAULT_BRAND,
    ...(sourceBrand || DEFAULT_BRAND),
  });
  hydratedBrand.brandTone = normalizeBrandTone(hydratedBrand.brandTone);
  hydratedBrand.useBrandVoice = hydratedBrand.useBrandVoice !== false;
  // Preserva styleKit da marca no perfil embutido no doc (para reaplicar / sync).
  const sameBrand = !seeded.brand || seeded.brand.id === fallbackBrand?.id;
  if (!hydratedBrand.styleKit && sameBrand && fallbackBrand?.styleKit) {
    hydratedBrand.styleKit = cloneBrandStyleKit(fallbackBrand);
  } else if (hydratedBrand.styleKit) {
    hydratedBrand.styleKit = normalizeStyleKit(hydratedBrand.styleKit);
  }
  // Um pacote explícito pode estar vazio porque a pessoa removeu o briefing,
  // desativou a logo ou escolheu apenas uma logo. Só a ausência herda a marca.
  const seedHasKit = seeded.styleKit && typeof seeded.styleKit === 'object'
    && !Array.isArray(seeded.styleKit);
  const inheritedKit = seedHasKit
    ? normalizeStyleKit(seeded.styleKit)
    : cloneBrandStyleKit(hydratedBrand);
  return {
    ...DEFAULT_DOC,
    ...seeded,
    brand: hydratedBrand,
    styleKit: inheritedKit,
    slides: Array.isArray(seeded.slides) && seeded.slides.length
      ? seeded.slides
      : [mkSlide(1, hydratedBrand)],
  };
}

/**
 * Foto de fundo de um card no backup: volta embutida em data URL quando os
 * bytes estão neste navegador. `missing` avisa que o card ficou sem a foto.
 */
export async function fundoDoSlideParaBackup(sl, lerImagem = imagemComoDataUrl) {
  if (!sl?.bgImageId) {
    // DB-10: a foto existe na conta, mas os bytes não estão neste navegador
    // (projeto nunca aberto aqui, ou só a prévia temporária). O arquivo sai
    // sem ela, então o card entra na contagem do aviso.
    const embutida = typeof sl?.bgImage === 'string' && sl.bgImage.startsWith('data:');
    return { slide: sl, missing: !!sl?.bgImageAssetId && !embutida };
  }
  try {
    const dataUrl = await lerImagem(sl.bgImageId);
    if (!dataUrl) return { slide: sl, missing: true };
    return { slide: { ...sl, bgImage: dataUrl }, missing: false };
  } catch {
    return { slide: sl, missing: true };
  }
}

export function useLibrary({
  library, setLibrary,
  libraryFolders, setLibraryFolders,
  activeDocId, setActiveDocId,
  history, slides, brand, brandRoster, setBrandRoster, activeBrandId, setActiveBrandId,
  setLibraryOpen, toast, setError,
  visualPresets = PRESENTATION_VISUAL_PRESETS,
}) {
  useEffect(() => {
    const migrated = detachLegacyTeamShareCopies(library);
    if (migrated === library) return;
    setLibrary(migrated);
    const active = migrated.find((entry) => entry.id === activeDocId);
    if (active?.doc) history.reset(active.doc);
  }, [activeDocId, history, library, setLibrary]);
  // Algumas ações encadeiam "criar pasta" e "aplicar ao projeto" no mesmo
  // clique. O ref é atualizado antes do próximo render para a segunda ação não
  // validar contra a lista antiga capturada pelo callback.
  const foldersLive = useRef(libraryFolders);
  foldersLive.current = libraryFolders;
  // Snapshot imediato: trocar/exportar não depende do debounce de autosave.
  const live = useRef(null);
  live.current = { id: activeDocId || library[0]?.id, doc: history.state };
  const snapshotEntries = useCallback((entries, snapshot = live.current) => entries.map((entry) => {
    if (entry.id !== snapshot.id || samePersistedDocument(entry.doc, snapshot.doc)) return entry;
    return { ...entry, doc: snapshot.doc, updatedAt: Date.now() };
  }), []);
  const flushCurrent = useCallback(() => {
    const snapshot = live.current;
    setLibrary(entries => snapshotEntries(entries, snapshot));
  }, [setLibrary, snapshotEntries]);
  // ── BIBLIOTECA: handlers ────────────────────────────────────────────────────
  const renameDoc = useCallback((docId, newName) => {
    setLibrary(prev => prev.map(e => e.id === docId ? { ...e, name: newName, updatedAt: Date.now() } : e));
  }, []);
  const setDocStatus = useCallback((docId, newStatus) => {
    const entry = library.find((item) => item.id === docId);
    if (newStatus === 'scheduled' && !entry?.publicationDate) {
      toast('Escolha uma data no calendário antes de marcar como agendado.', 'info', 4200);
      return;
    }
    setLibrary(prev => prev.map((item) => item.id === docId
      ? { ...item, status: newStatus, updatedAt: Date.now() }
      : item));
  }, [library, setLibrary, toast]);
  const setDocFolder = useCallback((docId, folderId) => {
    setLibrary(prev => setEntryFolder(prev, docId, folderId, foldersLive.current));
  }, [setLibrary]);
  const setDocPublicationDate = useCallback((docId, date) => {
    setLibrary(prev => setEntryPublicationDate(prev, docId, date));
  }, [setLibrary]);
  const createFolder = useCallback((name) => {
    const id = uid();
    try {
      const next = createLibraryFolder(foldersLive.current, name, () => id);
      foldersLive.current = next;
      setLibraryFolders(next);
      return id;
    } catch (error) {
      toast(error.message, 'error');
      return null;
    }
  }, [setLibraryFolders, toast]);
  const renameFolder = useCallback((folderId, name) => {
    try {
      setLibraryFolders(renameLibraryFolder(libraryFolders, folderId, name));
    } catch (error) {
      toast(error.message, 'error');
    }
  }, [libraryFolders, setLibraryFolders, toast]);
  const deleteFolder = useCallback((folderId) => {
    setLibrary(prev => removeLibraryFolder(prev, [], folderId).library);
    setLibraryFolders(prev => removeLibraryFolder([], prev, folderId).folders);
  }, [setLibrary, setLibraryFolders]);
  const [shellView, setShellView] = useState(readInitialShellView);
  useEffect(() => {
    lsSet(SK.shellView, shellView);
  }, [shellView]);

  const openDoc = useCallback((docId) => {
    flushCurrent();
    setActiveDocId(docId);
    setLibraryOpen(false);
    setShellView('project');
  }, []);
  const newDoc = useCallback((seedDoc = null, name = 'Nova comunicação', { shellView: nextView = 'project' } = {}) => {
    // Aplica brand ativo no doc novo
    const activeBrand = brandRoster.find(b => b.id === activeBrandId) || brandRoster[0] || DEFAULT_BRAND;
    // Projeto novo = contexto próprio vazio, salvo quando o seed traz contexto.
    // A identidade do seed tem precedência sobre o perfil global ativo.
    const baseDoc = buildSeededLibraryDoc(seedDoc, activeBrand);
    const entry = mkLibEntry(baseDoc, name);
    const snapshot = live.current;
    setLibrary(prev => [entry, ...snapshotEntries(prev, snapshot)]);
    setActiveDocId(entry.id);
    setLibraryOpen(false);
    setShellView(nextView === 'home' ? 'home' : 'project');
    return entry;
  }, [brandRoster, activeBrandId]);
  const duplicateDoc = useCallback((docId) => {
    const snapshot = live.current;
    setLibrary(prev => {
      const currentEntries = snapshotEntries(prev, snapshot);
      const src = currentEntries.find(e => e.id === docId);
      if (!src) return prev;
      const copy = mkLibEntry(detachTeamShareMetadata(src.doc), `${src.name} (cópia)`, { folderId: src.folderId || '' });
      return [copy, ...currentEntries];
    });
  }, []);

  /** Novo projeto com o mesmo contexto (styleKit + brand), slides vazios — Fatia 3 recorrente. */
  const newFromContext = useCallback((docId, requestedKind = null) => {
    flushCurrent();
    const snapshot = live.current;
    const src = (library.find((e) => e.id === docId)
      || (snapshot.id === docId ? { id: docId, doc: snapshot.doc, name: '', folderId: '' } : null));
    const liveSrc = src?.id === snapshot.id
      ? { ...src, doc: snapshot.doc }
      : src;
    if (!liveSrc?.doc) {
      toast?.('Projeto de origem não encontrado.', 'error');
      return;
    }
    const srcDoc = ensureDocShape(liveSrc.doc);
    const sourceKind = srcDoc.fmt === 'apresentacao' || srcDoc.creativePreset === 'apresentacao'
      ? 'apresentacao'
      : 'carrossel';
    const productKind = requestedKind === 'apresentacao' || requestedKind === 'carrossel'
      ? requestedKind
      : sourceKind;
    const hydratedBrand = hydrateBrandTextColors({ ...(srcDoc.brand || DEFAULT_BRAND) });
    const presentationPresetId = sourceKind === 'apresentacao' && srcDoc.visualPreset
      ? srcDoc.visualPreset
      : DEFAULT_PRESENTATION_VISUAL_PRESET_ID;
    const carouselPresetId = sourceKind === 'carrossel'
      ? visualPresets.find((preset) => (
          preset?.id === srcDoc.visualPreset && preset.productKind !== 'apresentacao'
        ))?.id || null
      : null;
    const kit = srcDoc.styleKit || { stylePrompt: '', contextMd: '', refImages: [] };
    const baseSeed = {
      ...(productKind === 'apresentacao'
        ? presentationDocPatch({ pathId: srcDoc.presentationPath })
        : {
            productKind: 'carrossel',
            fmt: 'carrossel',
            creativePreset: sourceKind === 'carrossel' ? (srcDoc.creativePreset || 'livre') : 'livre',
          }),
      brand: hydratedBrand,
      styleKit: {
        stylePrompt: kit.stylePrompt || '',
        contextMd: kit.contextMd || '',
        refImages: Array.isArray(kit.refImages) ? [...kit.refImages] : [],
        logo: kit.logo || null,
        logoOnGenerate: kit.logoOnGenerate !== false,
      },
      mode: srcDoc.mode || 'editorial',
      ...(productKind === 'apresentacao' ? {
        visualPreset: presentationPresetId,
      } : {
        visualPreset: String(srcDoc.visualPreset || '').startsWith('presentation_')
          ? null
          : (srcDoc.visualPreset || null),
      }),
      material: { content: '', sources: '', context: '' },
      caption: '',
      slides: [mkSlide(1, hydratedBrand)],
    };
    const seed = productKind === 'apresentacao'
      ? applyPresentationVisualPresetToDoc(
          baseSeed,
          presentationPresetId,
          visualPresets,
          { initialize: true },
        )
      : sourceKind === 'apresentacao'
        ? applyCarouselVisualPresetToDoc(baseSeed)
        : carouselPresetId
          ? applyCarouselVisualPresetToDoc(
              baseSeed,
              carouselPresetId,
              visualPresets,
              { fmt: baseSeed.fmt },
            )
          : baseSeed;
    // Carrossel novo já nasce desenhado: com o estilo da origem ou, se ela não
    // tinha, com o desenho de base nas cores e fontes da marca.
    if (productKind === 'carrossel') {
      const catalog = [...visualPresets, ...VISUAL_PRESETS];
      const presetId = seed.visualPreset || BASE_CAROUSEL_VISUAL_PRESET_ID;
      seed.slides = designAddedSlides(seed.slides, 0, {
        preset: catalog.find((preset) => preset?.id === presetId), brand: seed.brand,
        overrides: getSlideOverridesForPreset(presetId, catalog), repeatLast: false,
      });
    }
    const baseName = (liveSrc.name || 'Projeto').replace(/\s*\(cópia\)\s*$/i, '').trim() || 'Projeto';
    const entry = mkLibEntry(seed, `${baseName} · novo`, { folderId: liveSrc.folderId || '' });
    setLibrary((prev) => [entry, ...snapshotEntries(prev, snapshot)]);
    setActiveDocId(entry.id);
    setLibraryOpen(false);
    setShellView('project');
    trackEvent('new_from_context');
    toast?.(
      productKind === 'apresentacao'
        ? 'Nova apresentação com o mesmo contexto. Slides em branco.'
        : 'Nova narrativa de comunicação com o mesmo contexto. Cards em branco.',
      'success',
      4000,
    );
  }, [library, flushCurrent, setLibrary, setActiveDocId, setLibraryOpen, toast, snapshotEntries, visualPresets]);

  /**
   * Cria vários rascunhos de série a partir de seeds (ideias aprovadas).
   * Abre o primeiro rascunho. Herda styleKit do seed.
   */
  const createSeriesDrafts = useCallback((drafts = []) => {
    if (!Array.isArray(drafts) || !drafts.length) return;
    flushCurrent();
    const snapshot = live.current;
    const activeBrand = brandRoster.find((b) => b.id === activeBrandId) || brandRoster[0] || DEFAULT_BRAND;
    const hydratedBrand = hydrateBrandTextColors({ ...activeBrand });
    const entries = drafts.map((draft) => {
      const rawSeed = draft.seedDoc && typeof draft.seedDoc === 'object'
        ? draft.seedDoc
        : {};
      const seedDoc = buildSeededLibraryDoc({
        ...rawSeed,
        quickPromptDraft: typeof rawSeed.quickPromptDraft === 'string'
          ? rawSeed.quickPromptDraft
          : String(draft.quickPrompt || ''),
      }, hydratedBrand);
      return mkLibEntry(seedDoc, draft.name || 'Rascunho da série', {
        folderId: draft.folderId || '',
        publicationDate: draft.publicationDate || '',
      });
    });
    setLibrary((prev) => [...entries, ...snapshotEntries(prev, snapshot)]);
    setActiveDocId(entries[0].id);
    setLibraryOpen(false);
    setShellView('project');
    trackEvent('series_drafts_created', { count: String(entries.length) });
    return entries;
  }, [brandRoster, activeBrandId, flushCurrent, setLibrary, setActiveDocId, setLibraryOpen, snapshotEntries]);
  const deleteDoc = useCallback((docId) => {
    if (docId && rememberDeletedProjectIds([docId]) === null) {
      toast?.('Outra aba está atualizando sua conta. Recarregue esta aba antes de excluir o projeto.', 'warning', 5000);
      return;
    }
    setLibrary(prev => {
      const next = prev.filter(e => e.id !== docId);
      if (next.length === 0) {
        setActiveDocId(null);
        history.reset(ensureDocShape(DEFAULT_DOC));
        setShellView('home');
        return [];
      }
      if (docId === activeDocId) setActiveDocId(next[0].id);
      return next;
    });
  }, [activeDocId, toast]);


  // ── EXPORT / IMPORT de projetos ─────────────────────────────────────────────
  // Exporta UMA entrada da biblioteca como arquivo .json
  /**
   * O backup tem de ser autossuficiente: as imagens vivem no IndexedDB deste
   * navegador, logo exportar só o `bgImageId` daria um ficheiro que abre sem fotos
   * noutra máquina. Aqui voltam a ser embutidas em data URL.
   */
  const comImagensEmbutidas = useCallback(async (entries) => {
    let missingBg = 0;
    const out = await Promise.all(
      (entries || []).map(async (entry) => {
        const slides = entry?.doc?.slides;
        if (!Array.isArray(slides)) return entry;
        const novos = await Promise.all(slides.map(async (sl) => {
          sl = await exportSlideLogo(sl);
          sl = await exportSlideReference(sl);
          if (Array.isArray(sl.imageReferences) && sl.imageReferences.length) {
            const portable = await exportProjectReferences({ refImages:sl.imageReferences });
            sl = { ...sl, imageReferences:portable.refImages };
          }
          const fundo = await fundoDoSlideParaBackup(sl);
          if (fundo.missing) missingBg += 1;
          return fundo.slide;
        }));
        return {
          ...entry,
          doc: {
            ...entry.doc,
            slides: novos,
            brand: await exportBrandLogo(entry.doc.brand),
            styleKit: await exportProjectReferences(entry.doc.styleKit),
          },
        };
      }),
    );
    return { entries: out, missingBg };
  }, []);

  const exportDoc = useCallback(async (docId) => {
    const entry = snapshotEntries(library).find(e => e.id === docId);
    if (!entry) return;
    let comImagens;
    let missingBg = 0;
    try {
      const packed = await comImagensEmbutidas([entry]);
      [comImagens] = packed.entries;
      missingBg = packed.missingBg;
    } catch (err) { toast(err.message, 'error'); return; }
    const folders = comImagens.folderId
      ? libraryFolders.filter(folder => folder.id === comImagens.folderId)
      : [];
    const blob = new Blob([JSON.stringify({ vcVersion: 2, folders, docs: [comImagens] }, null, 2)], { type: 'application/json' });
    const fname = `${(entry.name || 'carrossel').replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'carrossel'}.json`;
    if (!(await downloadBlob(blob, fname))) return;
    if (missingBg > 0) {
      toast(`Backup "${fname}" salvo — ${missingBg} slide(s) sem imagem de fundo no arquivo.`, 'warning', 5500);
    } else {
      toast(`Backup "${fname}" salvo. Importe depois pra restaurar.`, 'success', 4500);
    }
    trackEvent('export_json_single', { size_kb: String(Math.round(blob.size / 1024)), missing_bg: String(missingBg) });
  }, [library, libraryFolders, toast, comImagensEmbutidas]);

  // Exporta TODA a biblioteca de uma vez
  const exportAllDocs = useCallback(async () => {
    let docs;
    let brands;
    let missingBg = 0;
    try {
      const packed = await comImagensEmbutidas(snapshotEntries(library));
      docs = packed.entries;
      missingBg = packed.missingBg;
      brands = await Promise.all((brandRoster || []).map((profile) => exportBrandLogo(profile)));
    } catch (err) { toast(err.message, 'error'); return; }
    const blob = new Blob([JSON.stringify({
      vcVersion: 3,
      folders: libraryFolders,
      brands,
      activeBrandId,
      docs,
    }, null, 2)], { type: 'application/json' });
    const fname = `moont-backup-${new Date().toISOString().slice(0,10)}.json`;
    if (!(await downloadBlob(blob, fname))) return;
    if (missingBg > 0) {
      toast(`Backup completo "${fname}" — ${library.length} projeto(s), ${missingBg} slide(s) sem imagem.`, 'warning', 6500);
    } else {
      toast(`Backup completo "${fname}" — ${library.length} projeto(s). Guarde em local seguro.`, 'success', 5500);
    }
    trackEvent('export_json_full', {
      project_count: String(library.length),
      size_kb: String(Math.round(blob.size / 1024)),
      missing_bg: String(missingBg),
    });
  }, [library, libraryFolders, brandRoster, activeBrandId, toast, comImagensEmbutidas]);

  // Importa um arquivo .json exportado anteriormente (merge na biblioteca)
  const importDocRef = useRef(null);
  const handleImportFile = useCallback((e, { canAdd } = {}) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        // GB-09: confere a forma antes de importar. Nome vira texto, id de
        // slide repetido é trocado e o que não é projeto é contado.
        const { entries: docs, skipped } = readBackupEntries(parsed, uid);
        if (!docs.length) throw new Error('Formato inválido');
        // O limite do plano vale para a quantidade do arquivo, conhecida só
        // aqui. Recusado antes de gravar qualquer coisa.
        if (typeof canAdd === 'function' && !canAdd(docs.length)) return;
        const { folders: importedFolders, remap: folderRemap } = mergeImportedFolders(
          libraryFolders,
          parsed.folders,
          uid,
        );
        const existingBrandIds = new Set((brandRoster || []).map((profile) => profile.id));
        const importedProfiles = [];
        const brandRemap = new Map();
        const importedProfileById = new Map();
        const hasPortableProfiles = Array.isArray(parsed.brands) && parsed.brands.length > 0;
        for (const rawProfile of (hasPortableProfiles ? parsed.brands : [])) {
          if (!rawProfile || typeof rawProfile !== 'object') continue;
          const originalId = String(rawProfile.id || '');
          const nextId = originalId && !existingBrandIds.has(originalId) ? originalId : uid();
          existingBrandIds.add(nextId);
          const restored = hydrateBrandTextColors(await importBrandLogo({
            ...rawProfile,
            id: nextId,
          }));
          restored.brandTone = normalizeBrandTone(restored.brandTone);
          restored.useBrandVoice = restored.useBrandVoice !== false;
          importedProfiles.push(restored);
          importedProfileById.set(nextId, restored);
          if (originalId) brandRemap.set(originalId, nextId);
        }
        // Cada doc importado recebe um novo id pra evitar conflitos
        const newEntries = docs.map(e => normalizeLibraryEntry({
          ...e,
          id: uid(),
          name: e.name,
          folderId: folderRemap.get(e.folderId) || '',
          importedAt: Date.now(),
          // Um backup é uma nova biblioteca local. Nunca herda o vínculo de
          // publicação da equipe do projeto de origem.
          doc: ensureDocShape(detachTeamShareMetadata(e.doc || {})),
        }, importedFolders));
        // As imagens vêm embutidas em data URL no backup. Passam para o
        // IndexedDB agora, senão voltariam a pesar no localStorage e seriam
        // apagadas quando a quota enchesse.
        for (const entry of newEntries) {
          if (entry.doc) {
            const portableBrandLogo = entry.doc.brand?.logo;
            const portableKitLogo = entry.doc.styleKit?.logo?.dataUrl;
            const originalBrandId = String(entry.doc.brand?.id || '');
            entry.doc.styleKit = await migrateProjectReferences(entry.doc.styleKit);
            // Em backups v1/v2, vários projetos podiam usar o mesmo id
            // (`default`) com bios e logos diferentes. Só é seguro deduplicar
            // por id quando o backup trouxe a coleção explícita de perfis v3.
            const mappedBrandId = hasPortableProfiles
              ? brandRemap.get(originalBrandId)
              : null;
            const mappedProfile = importedProfileById.get(mappedBrandId);
            if (mappedProfile) {
              entry.doc.brand = hydrateBrandTextColors({
                ...entry.doc.brand,
                id: mappedProfile.id,
                logo: mappedProfile.logo || null,
                logoImageId: mappedProfile.logoImageId || null,
              });
            } else if (
              portableBrandLogo
              && portableBrandLogo === portableKitLogo
              && entry.doc.styleKit?.logo?.imageId
            ) {
              entry.doc.brand = {
                ...entry.doc.brand,
                logo: null,
                logoImageId: entry.doc.styleKit.logo.imageId,
              };
            } else {
              entry.doc.brand = await importBrandLogo(entry.doc.brand);
            }
            // Backups v1/v2 não tinham `brands`. Transformamos cada identidade
            // encontrada nos projetos em perfil reutilizável, remapeando IDs que
            // já existam neste navegador.
            if (!mappedProfile && entry.doc.brand) {
              let profileId = null;
              let profile = null;
              if (!profile) {
                profileId = originalBrandId && !existingBrandIds.has(originalBrandId)
                  ? originalBrandId
                  : uid();
                existingBrandIds.add(profileId);
                profile = hydrateBrandTextColors({ ...entry.doc.brand, id: profileId });
                profile.brandTone = normalizeBrandTone(profile.brandTone);
                profile.useBrandVoice = profile.useBrandVoice !== false;
                importedProfiles.push(profile);
                importedProfileById.set(profileId, profile);
                if (hasPortableProfiles && originalBrandId) brandRemap.set(originalBrandId, profileId);
              }
              entry.doc.brand = hydrateBrandTextColors({
                ...entry.doc.brand,
                id: profileId,
                logo: profile.logo || null,
                logoImageId: profile.logoImageId || null,
              });
            }
          }
          const slides = entry?.doc?.slides;
          if (!Array.isArray(slides)) continue;
          entry.doc = {
            ...entry.doc,
            slides: await Promise.all(slides.map(async (sl) => {
              sl = await importSlideLogo(sl);
              sl = await importSlideReference(sl);
              if (Array.isArray(sl.imageReferences) && sl.imageReferences.length) {
                const migrated = await migrateProjectReferences({ refImages:sl.imageReferences });
                sl = { ...sl, imageReferences:migrated.refImages };
              }
              if (typeof sl?.bgImage !== 'string' || !sl.bgImage.startsWith('data:')) return sl;
              try {
                return {
                  ...sl,
                  ...(await guardarImagemDoSlide(sl.bgImage)),
                  bgImageFailed: false,
                  bgImageError: null,
                };
              } catch { return sl; }
            })),
          };
        }
        setLibrary(prev => [...newEntries, ...prev]);
        setLibraryFolders(importedFolders);
        if (importedProfiles.length) {
          setBrandRoster?.((current) => [...current, ...importedProfiles]);
        }
        // Ativa o primeiro importado
        setActiveDocId(newEntries[0].id);
        const requestedActiveBrand = hasPortableProfiles
          ? brandRemap.get(String(parsed.activeBrandId || ''))
          : null;
        const firstImportedBrand = newEntries[0]?.doc?.brand?.id;
        if (requestedActiveBrand || firstImportedBrand) {
          setActiveBrandId?.(requestedActiveBrand || firstImportedBrand);
        }
        setLibraryOpen(false);
        setShellView('project');
        if (skipped > 0) {
          toast(
            `${skipped === 1 ? '1 item do arquivo não é um projeto e ficou' : `${skipped} itens do arquivo não são projetos e ficaram`} de fora. ${newEntries.length === 1 ? '1 projeto foi importado' : `${newEntries.length} projetos foram importados`}.`,
            'warning', 8000,
          );
        }
      } catch {
        // Um backup inválido não é quota de armazenamento. O evento de quota
        // cria deliberadamente um aviso persistente até `quota-recovered`;
        // para arquivo ruim, informe e desapareça automaticamente.
        reportInvalidBackup(toast);
      }
    };
    reader.readAsText(file);
  }, [
    libraryFolders, brandRoster,
    setLibrary, setLibraryFolders, setBrandRoster,
    setActiveDocId, setActiveBrandId, setLibraryOpen, setShellView, toast,
  ]);

  return {
    renameDoc, setDocStatus, setDocFolder, setDocPublicationDate,
    createFolder, renameFolder, deleteFolder,
    openDoc, newDoc, duplicateDoc, newFromContext, createSeriesDrafts, deleteDoc,
    exportDoc, exportAllDocs, handleImportFile,
    shellView, setShellView, importDocRef,
  };
}
