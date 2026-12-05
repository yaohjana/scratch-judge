(function () {
  if (typeof THREE === 'undefined') {
    console.warn('Three.js not loaded; 3D world disabled.');
    return;
  }

  const state3d = {
    initialized: false,
    renderer: null,
    scene: null,
    camera: null,
    viewportEl: null,
    overlayEl: null,
    raycaster: new THREE.Raycaster(),
    pointer: new THREE.Vector2(),

    // Camera spherical orbit around target
    currentTarget: new THREE.Vector3(-68, 0.6, 0),
    desiredTarget: new THREE.Vector3(-68, 0.6, 0),
    radius: 25,
    desiredRadius: 25,
    azimuth: 0.10,
    desiredAzimuth: 0.10,
    polar: 0.82,
    desiredPolar: 0.82,
    isOverview: false,
    savedView: null,

    // Dynamic world groups
    biomeGroup: new THREE.Group(),
    landmarkGroup: new THREE.Group(),
    groundMesh: null,
    oceanMesh: null,
    oceanFoamMesh: null,
    pathGroup: new THREE.Group(),
    nodesGroup: new THREE.Group(),
    heroGroup: null,
    heroParts: {},
    heroPos: new THREE.Vector3(-84, 0.8, 4),
    heroMove: null,

    // Animation references
    animatedGears: [],
    animatedCrystals: [],
    animatedFlags: [],
    animatedMonsters: [],
    animatedWaves: [],
    shoreSurfMeshes: [],
    riverStreaks: [],
    lakeRipples: [],
    clouds: [],
    interactableMeshes: [],
    npcGroups: [],
    starField: null,

    nodesData: [],
    nodeMeshes: [],
    overlayNodes: [],
    selectedIndex: 0,
    clock: new THREE.Clock()
  };

  function toWorldPos(node) {
    const wx = (node.x - 1900) / 21.0; // -87 .. +87
    const wz = (node.y - 315) / 14.5;  // -12.5 .. +12.5
    // Unified continent elevation so stages, 2D roads, bridges & landmarks sit naturally together
    const wy = 0.24 + Math.sin((wx + 90) * 0.22 + (wz + 12) * 0.15) * 0.06;
    return new THREE.Vector3(wx, wy, wz);
  }

  function createSharedFlagGeometry() {
    const geom = new THREE.BufferGeometry();
    const vertices = new Float32Array([
      0, 0.46, 0,
      1.05, 0.23, 0,
      0, 0.0, 0
    ]);
    geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geom.computeVertexNormals();
    return geom;
  }

  function refreshGroundTexture() {
    if (!state3d.groundMesh || !window.ScratchMap2DArt) return;
    const oldTex = state3d.groundMesh.material.map;
    const newTex = window.ScratchMap2DArt.createContinentGroundTexture(state3d.nodesData);
    state3d.groundMesh.material.map = newTex;
    state3d.groundMesh.material.needsUpdate = true;
    if (oldTex && oldTex.dispose) oldTex.dispose();
  }

  function buildBiomes() {
    const g = state3d.biomeGroup;
    const lg = state3d.landmarkGroup;
    g.clear();
    lg.clear();
    state3d.animatedGears = [];
    state3d.animatedCrystals = [];
    state3d.animatedMonsters = [];
    state3d.animatedWaves = [];
    state3d.shoreSurfMeshes = [];
    state3d.riverStreaks = [];
    state3d.lakeRipples = [];
    state3d.clouds = [];
    state3d.interactableMeshes = [];
    state3d.npcGroups = [];

    // ===== 3-LAYER DYNAMIC ANIMATED OCEAN & 2D ILLUSTRATED CONTINENT MAP =====
    const oceanTex = window.ScratchMap2DArt ? window.ScratchMap2DArt.createOceanWaveTexture() : null;
    const oceanMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 170, 88, 44),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: oceanTex,
        roughness: 0.28,
        metalness: 0.18
      })
    );
    oceanMesh.rotation.x = -Math.PI / 2;
    oceanMesh.position.set(0, -0.18, 0);
    g.add(oceanMesh);
    state3d.oceanMesh = oceanMesh;

    const foamTex = window.ScratchMap2DArt ? window.ScratchMap2DArt.createOceanFoamTexture() : null;
    const oceanFoamMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 170, 1, 1),
      new THREE.MeshBasicMaterial({
        map: foamTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false
      })
    );
    oceanFoamMesh.rotation.x = -Math.PI / 2;
    oceanFoamMesh.position.set(0, -0.06, 0);
    oceanFoamMesh.renderOrder = 1;
    g.add(oceanFoamMesh);
    state3d.oceanFoamMesh = oceanFoamMesh;

    const mapTex = window.ScratchMap2DArt
      ? window.ScratchMap2DArt.createContinentGroundTexture(state3d.nodesData)
      : null;
    const groundMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: mapTex,
      transparent: true,
      alphaTest: 0.02
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 56), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0.02, 0);
    ground.renderOrder = 2;
    g.add(ground);
    state3d.groundMesh = ground;

    // Rolling 3D Shoreline Wave-Crest Ribbons + Lapping Shore Surf Layers (海浪拍打岸邊)
    if (window.ScratchMap2DArt && window.ScratchMap2DArt.createShorelineSurfTexture) {
      [0, 1].forEach(ringIdx => {
        const surfTex = window.ScratchMap2DArt.createShorelineSurfTexture(ringIdx);
        const surfMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(200, 56),
          new THREE.MeshBasicMaterial({
            map: surfTex,
            transparent: true,
            opacity: 0.72,
            depthWrite: false
          })
        );
        surfMesh.rotation.x = -Math.PI / 2;
        surfMesh.position.set(0, 0.024 + ringIdx * 0.003, 0);
        surfMesh.renderOrder = 3;
        surfMesh.userData.ringIdx = ringIdx;
        g.add(surfMesh);
        state3d.shoreSurfMeshes.push(surfMesh);
      });
    }

    const waveGeo = new THREE.TorusGeometry(2.1, 0.11, 6, 18, Math.PI * 0.65);
    [
      [-84, -20.5, 0, 1], [-71, -21.8, 0, 1], [-57, -20.8, 0, 1], [-46, -18.5, -0.3, 0.9],
      [-79, -20.0, 0.1, 1], [-64, -20.5, -0.1, 1],
      [-82, 20.0, 0, -1], [-68, 20.5, 0, -1], [-57, 19.0, 0, -1], [-54, 21.0, 0, -1],
      [-91, 11.5, 0.8, -0.4], [-92, 4.0, 0.9, 0.0], [-92, -4.0, 0.9, 0.2], [-91, -12.0, 0.7, 0.5],
      [-36, -8.5, 0.2, 0.8], [-34, 8.5, 0.3, -0.8], [-26, 6.5, 0.5, -0.5], [-20, -9.2, -0.2, 0.9],
      [-15, 7.5, 0.2, -0.9], [-9, -8.5, -0.3, 0.8], [-6, 10.5, -0.3, -0.8], [-40, -11.0, 0.4, 0.7],
      [-30, -1.5, 0.1, -0.9], [-21, 5.5, -0.2, -0.9], [-12, 1.5, 0.3, 0.8], [-4, -1.0, -0.5, 0.7],
      [8, -21.0, 0, 1], [25, -21.5, 0, 1], [44, -21.0, 0, 1], [64, -21.5, 0, 1], [84, -20.0, -0.2, 0.9],
      [14, 20.5, 0, -1], [36, 21.0, 0, -1], [58, 20.5, 0, -1], [80, 20.5, -0.2, -0.9], [93, 2.0, -0.9, 0]
    ].forEach(([wx, wz, dx, dz], k) => {
      const wMat = new THREE.MeshBasicMaterial({
        color: k % 2 === 0 ? 0xe0f2fe : 0x7dd3fc,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      const wave = new THREE.Mesh(waveGeo, wMat);
      wave.rotation.order = 'YXZ';
      wave.rotation.y = Math.atan2(dx, dz) + Math.PI * 0.68;
      wave.rotation.x = Math.PI / 2;
      wave.position.set(wx, 0.03, wz);
      wave.renderOrder = 3;
      wave.userData = { baseX: wx, baseZ: wz, dirX: dx, dirZ: dz, phase: (k * 0.27) % 1 };
      g.add(wave);
      state3d.animatedWaves.push(wave);
    });

    // Flowing River Streaks & Mirror Lake Ripples (河流流動效果與湖面漣漪)
    if (window.ScratchMap2DArt && window.ScratchMap2DArt.RIVER_PATHS) {
      const riverDefs = [
        { key: 'forestRiver', count: 16, kind: 'water', speed: 0.09 },
        { key: 'eastBrook', count: 12, kind: 'water', speed: 0.095 },
        { key: 'magmaRiver', count: 14, kind: 'magma', speed: 0.085 },
        { key: 'iceRiver', count: 14, kind: 'water', speed: 0.10 }
      ];
      const streakGeo = new THREE.PlaneGeometry(2.2, 0.55);
      const waterTex = window.ScratchMap2DArt.createRiverStreakTexture('water');
      const magmaTex = window.ScratchMap2DArt.createRiverStreakTexture('magma');

      riverDefs.forEach(def => {
        const rawPts = window.ScratchMap2DArt.RIVER_PATHS[def.key];
        if (!rawPts) return;
        const curve = new THREE.CatmullRomCurve3(rawPts.map(([rx, rz]) => new THREE.Vector3(rx, 0.032, rz)));
        const tex = def.kind === 'magma' ? magmaTex : waterTex;
        for (let i = 0; i < def.count; i++) {
          const sMat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            opacity: 0.82,
            depthWrite: false
          });
          const streak = new THREE.Mesh(streakGeo, sMat);
          streak.rotation.order = 'YXZ';
          streak.rotation.x = -Math.PI / 2;
          streak.renderOrder = 3;
          streak.userData = {
            curve,
            progress: i / def.count,
            speed: def.speed + (i % 3) * 0.008,
            lateral: ((i % 3) - 1) * 0.18
          };
          g.add(streak);
          state3d.riverStreaks.push(streak);
        }
      });

      const rippleGeo = new THREE.RingGeometry(0.4, 0.58, 28);
      for (let i = 0; i < 3; i++) {
        const rMesh = new THREE.Mesh(
          rippleGeo,
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })
        );
        rMesh.rotation.x = -Math.PI / 2;
        rMesh.position.set(-71.2, 0.032, -1.6);
        rMesh.renderOrder = 3;
        rMesh.userData.phase = i / 3;
        g.add(rMesh);
        state3d.lakeRipples.push(rMesh);
      }
    }

    // Drifting Semi-Transparent White Clouds (透明白雲偶爾飄過)
    if (window.ScratchMap2DArt && window.ScratchMap2DArt.createCloudTexture) {
      const cloudTexes = [0, 1, 2].map(v => window.ScratchMap2DArt.createCloudTexture(v));
      const cloudGeo = new THREE.PlaneGeometry(16, 8.5);
      [
        [-76, 6.2, -3.5, 1.35, 0.40],
        [-56, 7.2, 2.5, 1.18, 0.36],
        [-98, 6.5, -9.0, 1.45, 0.38],
        [-32, 6.8, -5.0, 1.25, 0.38],
        [-12, 7.6, 4.0, 1.55, 0.35],
        [14, 7.0, -7.0, 1.32, 0.38],
        [34, 8.0, 3.0, 1.48, 0.36],
        [58, 7.4, -4.0, 1.22, 0.40],
        [82, 8.2, 5.0, 1.60, 0.36],
        [-46, 6.4, 9.0, 1.28, 0.35]
      ].forEach(([cx, cy, cz, speed, op], k) => {
        const cMat = new THREE.MeshBasicMaterial({
          map: cloudTexes[k % cloudTexes.length],
          transparent: true,
          opacity: op,
          depthWrite: false
        });
        const cloud = new THREE.Mesh(cloudGeo, cMat);
        cloud.position.set(cx, cy, cz);
        cloud.rotation.x = -0.75;
        cloud.renderOrder = 12;
        cloud.userData = { speed, baseZ: cz, baseOpacity: op, phase: k * 1.1 };
        g.add(cloud);
        state3d.clouds.push(cloud);
      });
    }

    // ===== SELECTIVE HORIZON 3D MONUMENTS (BEHIND NORTHERN MOUNTAINS) =====
    // 1. Stylized World Tree overlooking northern forest border
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.45, 7.0, 10),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 })
    );
    trunk.position.set(-67, 3.5, -17.2);
    g.add(trunk);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.2, roughness: 0.65 });
    [[-67, 7.8, -17.2, 3.1], [-69.4, 6.7, -16.4, 2.2], [-64.6, 6.9, -16.8, 2.3], [-67, 9.6, -17.2, 2.0]].forEach(([x, y, z, r]) => {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), canopyMat);
      leaf.position.set(x, y, z);
      g.add(leaf);
    });

    // 2. Floating prism crystals guarding Archipelago waters
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.4
    });
    [[-37, 3.2, -14.5], [-24, 3.6, -15.0], [-14, 3.4, 15.0], [-6, 3.8, -14.5]].forEach(([cx, cy, cz], k) => {
      const cry = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), crystalMat);
      cry.scale.set(0.8, 1.5, 0.8);
      cry.position.set(cx, cy, cz);
      cry.userData.baseY = cy;
      cry.userData.phase = k * 1.4;
      g.add(cry);
      state3d.animatedCrystals.push(cry);
    });

    // 3. Giant Rotating 3D Clockwork Gears overlooking Citadel horizon
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.28, metalness: 0.6, roughness: 0.3 });
    [[14, 4.8, -16.2, 3.0], [35, 5.4, -16.2, 3.5]].forEach(([gx, gy, gz, r], k) => {
      const gearGroup = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.32, 8, 24), trimMat);
      gearGroup.add(ring);
      for (let i = 0; i < 6; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(r * 2.1, 0.28, 0.28), trimMat);
        spoke.rotation.z = (i * Math.PI) / 6;
        gearGroup.add(spoke);
      }
      gearGroup.position.set(gx, gy, gz);
      gearGroup.rotation.y = 0.18;
      gearGroup.userData.speed = k % 2 === 0 ? 0.5 : -0.4;
      g.add(gearGroup);
      state3d.animatedGears.push(gearGroup);
    });

    // 4. Grand Algorithmic Citadel Spire overlooking Astral horizon
    const citadel = new THREE.Group();
    const citMat = new THREE.MeshStandardMaterial({ color: 0x312e81, emissive: 0x1e1b4b, roughness: 0.35, metalness: 0.4 });
    const goldTrim = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.4, metalness: 0.7, roughness: 0.2 });
    const mainHall = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 4.2, 8), citMat);
    mainHall.position.y = 2.1;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(3.0, 3.2, 8), goldTrim);
    dome.position.y = 5.8;
    citadel.add(mainHall, dome);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.18, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.85 }));
    halo.rotation.x = Math.PI / 2.6;
    halo.position.y = 4.6;
    halo.userData.speed = 0.6;
    citadel.add(halo);
    state3d.animatedGears.push(halo);
    citadel.position.set(86, 0.0, -16.2);
    g.add(citadel);

    build2DLandmarks(lg);
    buildMonstersAndProps(g);

    // ===== HIGH-ALTITUDE CELESTIAL SPARKLES =====
    if (!state3d.starField) {
      const count = 420;
      const pos = new Float32Array(count * 3);
      const cols = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 240;
        pos[i * 3 + 1] = 18 + Math.random() * 34;
        pos[i * 3 + 2] = -28 + Math.random() * 45;
        const c = new THREE.Color().setHSL(0.52 + Math.random() * 0.2, 0.75, 0.85);
        cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      sg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      const sm = new THREE.PointsMaterial({ size: 0.28, vertexColors: true, transparent: true, opacity: 0.45 });
      state3d.starField = new THREE.Points(sg, sm);
      state3d.scene.add(state3d.starField);
    }
  }

  function showNpcSpeechBubble(grp) {
    const el = document.getElementById('monster-speech-bubble');
    if (!el || !grp?.userData?.npcName) return;
    el.innerHTML = `
      <div class="npc-name">${escapeText(grp.userData.npcName)}</div>
      <div>${escapeText(grp.userData.npcTip)}</div>
    `;
    el.classList.remove('hidden');
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => el.classList.add('hidden'), 4500);
  }

  function triggerNpcPoke(grp) {
    if (!grp) return;
    if (grp.userData.dungeonId === 'citadel' && typeof window.enterCitadelDungeon === 'function') {
      window.enterCitadelDungeon();
      return;
    }
    grp.userData.pokeTime = performance.now();
    window.ScratchAudio?.playMonsterPoke(grp.userData.npcSound || 'slime');
    showNpcSpeechBubble(grp);
    window.ScratchAchievements?.onNpcPoked();
  }

  function regAnim(obj, animType, phase) {
    obj.userData.animType = animType;
    obj.userData.phase = phase;
    obj.userData.baseY = obj.position.y;
    obj.userData.baseX = obj.position.x;
    obj.userData.baseRotY = obj.rotation.y;
    state3d.animatedMonsters.push(obj);
    return obj;
  }

  function makeInteractable(grp, npcName, npcSound, npcTip) {
    grp.userData.npcName = npcName;
    grp.userData.npcSound = npcSound;
    grp.userData.npcTip = npcTip;
    if (!grp.userData.animType) {
      regAnim(grp, 'static', 0);
    }
    grp.traverse(child => {
      if (child.isMesh || child.isSprite) {
        child.userData.npcGroup = grp;
        state3d.interactableMeshes.push(child);
      }
    });
    state3d.npcGroups.push(grp);
  }

  function build2DLandmarks(lg) {
    if (!window.ScratchMap2DArt) return;

    function addSpriteLandmark(kind, x, z, w, h, bannerTitle = '') {
      const sp = window.ScratchMap2DArt.createLandmarkSprite(kind, bannerTitle);
      sp.position.set(x, 0.06, z);
      sp.scale.set(w, h, 1);
      sp.renderOrder = 5;
      lg.add(sp);
      return sp;
    }

    // Horizon & Peninsula Mountain Ranges
    [[-85, -18.5], [-74, -19.2], [-57, -18.4], [-47, -16.2], [-48, 17.5]].forEach(([x, z]) => {
      addSpriteLandmark('mountain_brown', x, z, 11.5, 9.2);
    });
    [[6, -18.2], [23, -19.0], [39, -18.2], [13, 17.6]].forEach(([x, z]) => {
      addSpriteLandmark('mountain_volcano', x, z, 11.8, 9.6);
    });
    [[52, -18.8], [69, -19.4], [85, -18.4], [76, 17.5]].forEach(([x, z]) => {
      addSpriteLandmark('mountain_snow', x, z, 11.8, 9.5);
    });

    // 4 Named Capital Castles (Clickable RPG Lore & Hints)
    const capitals = [
      { kind: 'castle_forest', x: -70.5, z: -12.0, title: '🏰 晨曦王城', sound: 'chest', tip: '歡迎來到「晨曦王城」！王國的工程師都從輸入/輸出、變數與基本迴圈啟程喔！' },
      { kind: 'castle_harbor', x: -21.0, z: -11.5, title: '⚓ 星砂海港城', sound: 'chest', tip: '「星砂海港城」貿易繁盛：掌握雙向條件判斷與清單資料，就能航向世界各地！' },
      { kind: 'castle_citadel', x: 32.0, z: -11.5, title: '⚙️ 赤焰機巧堡', sound: 'clockwork', tip: '「赤焰機巧堡」轟隆運作中！活用巢狀迴圈與數學模數 (mod) 挑戰進階謎題！' },
      { kind: 'castle_sanctuary', x: 71.0, z: 2.0, title: '🌌 蒼穹星界聖殿', sound: 'chest', tip: '抵達最高殿堂「蒼穹星界聖殿」！運用排序、搜查與數學推導征服最後的試煉吧！' }
    ];
    capitals.forEach(c => {
      const grp = new THREE.Group();
      grp.position.set(c.x, 0.06, c.z);
      const sp = window.ScratchMap2DArt.createLandmarkSprite(c.kind, c.title);
      sp.scale.set(6.6, 5.8, 1);
      sp.renderOrder = 5;
      grp.add(sp);
      lg.add(grp);
      if (c.dungeonId) grp.userData.dungeonId = c.dungeonId;
      makeInteractable(grp, c.title, c.sound, c.tip);
    });

    // 2D Villages, Windmills, Watchtowers, Shrines & Dense Illustrated Tree Groves
    [
      ['village', -49.5, -11.0, 4.8, 4.4],
      ['village', -88.0, -12.5, 4.8, 4.4],
      ['village', -12.5, -4.5, 4.6, 4.2],
      ['village', 4.5, 11.5, 4.8, 4.4],
      ['windmill', -87.5, 1.5, 4.0, 3.8],
      ['windmill', -42.5, -7.2, 4.0, 3.8],
      ['watchtower', -52.5, -10.5, 3.6, 3.8],
      ['watchtower', 34.5, -12.5, 3.6, 3.8],
      ['watchtower', 47.5, -12.5, 3.6, 3.8],
      ['shrine', -25.0, -13.5, 4.4, 4.0],
      ['shrine', 84.5, 10.5, 4.4, 4.0],
      ['tree_grove', -89.0, -4.5, 4.8, 4.4],
      ['tree_grove', -64.5, -1.5, 4.8, 4.4],
      ['tree_grove', -55.0, -13.5, 4.8, 4.4],
      ['tree_grove', -72.0, 14.5, 4.8, 4.4],
      ['tree_grove', -48.0, 13.5, 4.8, 4.4],
      ['tree_grove', -4.0, -12.5, 4.6, 4.2]
    ].forEach(([kind, x, z, w, h]) => addSpriteLandmark(kind, x, z, w, h));
  }

  function buildMonstersAndProps(g) {
    function addEyes(parent, xOff, yPos, zPos, radius, mat) {
      [-xOff, xOff].forEach(ex => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 8), mat);
        eye.position.set(ex, yPos, zPos);
        parent.add(eye);
      });
    }

    function addAstralBase(parent) {
      const dais = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.25, 0.22, 8),
        new THREE.MeshStandardMaterial({ color: 0x4c1d95, emissive: 0x2e1065, emissiveIntensity: 0.35, roughness: 0.55 })
      );
      dais.position.y = 0.11;
      parent.add(dais);
    }

    // ===== REGION 0: 🌿 晨曦精靈森域 Monsters & Props (Plateau top Y = 0.0) =====
    const darkEyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const barkDarkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafBrightMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 0.25, roughness: 0.6 });
    const goldMetalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.35, metalness: 0.65, roughness: 0.28 });

    // 1. 森靈史萊姆 (Emerald Dew Slimes)
    const slimeMat = new THREE.MeshStandardMaterial({
      color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.32, roughness: 0.18, transparent: true, opacity: 0.9
    });
    [[-80.2, 0.0, -3.2], [-72.0, 0.0, 4.2], [-56.2, 0.0, -7.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), slimeMat);
      body.scale.set(1.12, 0.82, 1.08);
      body.position.y = 0.48;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.32, 6), leafBrightMat);
      stem.position.y = 1.05;
      const sprout = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), leafBrightMat);
      sprout.position.set(0.08, 1.24, 0);
      sprout.rotation.z = -0.45;
      grp.add(body, stem, sprout);
      addEyes(grp, 0.2, 0.56, 0.56, 0.08, darkEyeMat);
      grp.position.set(x, y, z);
      grp.rotation.y = (k - 1) * 0.4;
      g.add(grp);
      regAnim(grp, 'slime', k * 1.9);
      makeInteractable(grp, '🟢 森靈史萊姆', 'slime', [
        '咕嚕～善用「重複次數」積木，就能讓角色走出完美的多邊形路徑！',
        '噗嘰！試試看「當綠旗被點擊」，這是一切冒險積木的起點喔！',
        '咻～如果不知道座標在哪，先用「定位到 X:0 Y:0」回到舞台正中心吧！'
      ][k % 3]);
    });

    // 2. 孢子蘑菇怪 (Sporeling Mushroom Monsters)
    const mushStemMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 });
    const mushCapMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0x9f1239, emissiveIntensity: 0.22, roughness: 0.45 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
    [[-74.1, 0.0, -11.3], [-64.5, 0.0, 4.8]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.65, 10), mushStemMat);
      stem.position.y = 0.32;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mushCapMat);
      cap.position.y = 0.56;
      grp.add(stem, cap);
      [[0.36, 0.92, 0.25], [-0.34, 0.95, 0.22], [0.05, 1.15, -0.2], [0.28, 0.85, -0.35]].forEach(([sx, sy, sz]) => {
        const sp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), spotMat);
        sp.position.set(sx, sy, sz);
        grp.add(sp);
      });
      addEyes(grp, 0.14, 0.36, 0.34, 0.06, darkEyeMat);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'wobble', k * 2.1);
      makeInteractable(grp, '🍄 孢子蘑菇怪', 'mushroom', [
        '搖啊搖～在積木工作坊按「載入引導積木」，就能快速參考正解骨架喔！',
        '噗啵！「說出 ...」積木要完全符合題目的字元或數字順序才會 AC 喔！'
      ][k % 2]);
    });

    // 3. 古木樹人守衛 (Ancient Treant Guardian near B20)
    {
      const grp = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.65, 1.5, 9), barkDarkMat);
      trunk.position.y = 0.75;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.88, 1), leafBrightMat);
      crown.position.y = 1.85;
      const eyeGlow = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
      addEyes(grp, 0.19, 1.05, 0.46, 0.08, eyeGlow);
      [-0.65, 0.65].forEach((ax, idx) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.85, 6), barkDarkMat);
        arm.position.set(ax, 1.0, 0.08);
        arm.rotation.z = idx === 0 ? 0.65 : -0.65;
        grp.add(arm);
      });
      grp.add(trunk, crown);
      grp.position.set(-48.2, 0.0, -2.2);
      grp.rotation.y = -0.35;
      g.add(grp);
      regAnim(grp, 'breathe', 0.8);
      makeInteractable(grp, '🌳 古木樹人守衛', 'chest', '勇者啊，通過 B20 的循環試煉，前方的琉璃星砂群島才會承認你的實力！');
    }

    // 4. 魔導提燈路標 (Fairy Lantern Signposts)
    const signWoodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 0.95 });
    [[-88.0, 0.0, 5.0], [-78.8, 0.0, -5.8], [-70.9, 0.0, -2.8]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.7, 7), signWoodMat);
      post.position.y = 0.85;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.09), signWoodMat);
      plank.position.set(0.15, 1.38, 0.05);
      plank.rotation.z = 0.08;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.07, 0.07), signWoodMat);
      arm.position.set(0.28, 1.66, 0);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), lanternMat);
      lantern.position.set(0.55, 1.38, 0);
      grp.add(post, plank, arm, lantern);
      grp.position.set(x, y, z);
      grp.rotation.y = (k - 1) * 0.35;
      g.add(grp);
      makeInteractable(grp, '🏮 魔導提燈路標', 'chest', '指引旅人的妖精提燈：點擊 3D 底座或使用方向鍵 ← → 即可移動勇者喔！');
    });

    // Helper: Wooden Chest & Campfire
    function addChest(cx, cy, cz, rotY = 0) {
      const chest = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.44, 0.54), signWoodMat);
      box.position.y = 0.22;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.78, 8, 1, false, 0, Math.PI), signWoodMat);
      lid.rotation.z = Math.PI / 2;
      lid.position.y = 0.44;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.58), goldMetalMat);
      clasp.position.y = 0.42;
      chest.add(box, lid, clasp);
      chest.position.set(cx, cy, cz);
      chest.rotation.y = rotY;
      g.add(chest);
      makeInteractable(chest, '🧰 森域冒險寶箱', 'chest', '喀啦！寶箱小秘訣：每個通關 AC 關卡都會獲得豐富 XP，升級勇者稱號！');
    }

    // 5. 冒險者篝火與寶箱營地 / 寶箱木桶
    {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
      const camp = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.SphereGeometry(0.13, 6, 6), stoneMat);
        st.position.set(Math.cos(a) * 0.5, 0.09, Math.sin(a) * 0.5);
        camp.add(st);
      }
      [-0.6, 0.6].forEach(r => {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.85, 6), barkDarkMat);
        log.position.y = 0.11;
        log.rotation.z = Math.PI / 2;
        log.rotation.y = r;
        camp.add(log);
      });
      const flameOuter = new THREE.Mesh(
        new THREE.ConeGeometry(0.28, 0.75, 7),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.95 })
      );
      flameOuter.position.y = 0.38;
      const flameInner = new THREE.Mesh(
        new THREE.ConeGeometry(0.16, 0.48, 6),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.0 })
      );
      flameInner.position.y = 0.28;
      camp.add(flameOuter, flameInner);
      regAnim(flameOuter, 'breathe', 0.4);
      camp.position.set(-81.8, 0.0, 1.4);
      g.add(camp);
      addChest(-80.7, 0.0, 1.15, -0.45);
    }
    addChest(-63.5, 0.0, 5.8, 0.3);
    {
      const barrel = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.68, 10), signWoodMat);
      body.position.y = 0.34;
      const ironMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
      [0.2, 0.5].forEach(ry => {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 12), ironMat);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.y = ry;
        barrel.add(hoop);
      });
      barrel.add(body);
      barrel.position.set(-62.5, 0.0, 5.5);
      g.add(barrel);
    }

    // 6. 發光蘑菇叢與符文石 (Glowing Mushroom Clusters & Mossy Rune Stones)
    const glowCapMat = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 0.85 });
    const runeStoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
    [[-86.1, 0.0, -7.6], [-78.1, 0.0, -1.6], [-71.2, 0.0, -7.8], [-58.5, 0.0, -10.8], [-54.1, 0.0, 2.0]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), runeStoneMat);
      stone.scale.set(1.2, 0.85, 0.9);
      stone.position.set(-0.18, 0.26, 0);
      const runeShard = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), lanternMat);
      runeShard.scale.set(0.7, 1.4, 0.7);
      runeShard.position.set(0.24, 0.34, 0.1);
      grp.add(stone, runeShard);
      [[0.15, 0.22, -0.2, 0.22], [0.38, 0.16, -0.05, 0.16]].forEach(([mx, mh, mz, mr]) => {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, mh, 6), mushStemMat);
        st.position.set(mx, mh * 0.5, mz);
        const cp = new THREE.Mesh(new THREE.SphereGeometry(mr, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), glowCapMat);
        cp.position.set(mx, mh, mz);
        grp.add(st, cp);
      });
      grp.position.set(x, y, z);
      grp.rotation.y = k * 1.1;
      g.add(grp);
    });

    // ===== REGION 1: 💎 琉璃星砂群島 Monsters & Props =====
    const crabMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
    const aquaCrystalMat = new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 0.7, roughness: 0.2, metalness: 0.35 });

    // 1. 星砂晶甲蟹 (Crystal Shell Crabs)
    [[-38.5, 0.0, 2.2], [-21.0, 0.0, 1.2], [-12.5, 0.0, -3.2]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const shellBase = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 10), crabMat);
      shellBase.scale.set(1.25, 0.65, 1.0);
      shellBase.position.y = 0.26;
      const crystalBack = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), aquaCrystalMat);
      crystalBack.scale.set(1.1, 0.8, 1.0);
      crystalBack.position.set(0, 0.58, -0.05);
      grp.add(shellBase, crystalBack);
      [-0.55, 0.55].forEach((px, idx) => {
        const claw = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), crabMat);
        claw.position.set(px, 0.3, 0.38);
        claw.scale.set(1.1, 0.85, 1.3);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.1), crabMat);
        leg.position.set(idx === 0 ? -0.58 : 0.58, 0.14, 0.05);
        leg.rotation.z = idx === 0 ? 0.35 : -0.35;
        grp.add(claw, leg);
      });
      addEyes(grp, 0.16, 0.52, 0.38, 0.06, darkEyeMat);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'crab', k * 1.7);
      makeInteractable(grp, '🦀 星砂晶甲蟹', 'crab', [
        '喀嚓喀嚓！「如果...那麼...否則」條件判斷就像螃蟹左右橫移一樣精準！',
        '叮噹～使用「詢問並等待」搭配「(詢問的答案)」可以讀取使用者輸入喔！'
      ][k % 2]);
    });

    // 2. 潮汐水元素 (Tidal Water Elementals)
    const waterCoreMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75, roughness: 0.18, transparent: true, opacity: 0.9 });
    [[-28.0, 0.55, -3.0], [-3.0, 0.55, -10.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), waterCoreMat);
      core.position.y = 0.55;
      addEyes(grp, 0.16, 0.62, 0.4, 0.07, new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      const spinPart = new THREE.Group();
      spinPart.position.y = 0.55;
      [0.45, -0.45].forEach(rx => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.07, 8, 22), aquaCrystalMat);
        ring.rotation.x = Math.PI / 2 + rx;
        spinPart.add(ring);
      });
      grp.add(core, spinPart);
      grp.userData.spinPart = spinPart;
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'hoverSpin', k * 2.2);
      makeInteractable(grp, '💧 潮汐水元素', 'slime', '嘩啦～用「變數設為」與「變數改變」，就能像潮汐一樣精準累計總和！');
    });

    // 3. 深海觸手怪 (Lagoon Kraken Tentacles)
    const krakenMat = new THREE.MeshStandardMaterial({ color: 0x9333ea, emissive: 0x581c87, emissiveIntensity: 0.38, roughness: 0.45 });
    const suckerMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.4 });
    [[-34.5, -0.05, 5.0], [-18.5, -0.05, 6.2], [-3.6, -0.05, -2.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      [[0.36, 0.55, 0.0], [0.28, 1.05, 0.12], [0.2, 1.48, 0.25], [0.12, 1.82, 0.32]].forEach(([r, sy, offX], idx) => {
        const seg = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), krakenMat);
        seg.scale.set(1, 1.5, 1);
        seg.position.set(offX, sy - 0.15, 0);
        grp.add(seg);
        if (idx < 3) {
          const suck = new THREE.Mesh(new THREE.SphereGeometry(r * 0.32, 6, 6), suckerMat);
          suck.position.set(offX + r * 0.72, sy - 0.1, 0.12);
          grp.add(suck);
        }
      });
      grp.position.set(x, y, z);
      grp.rotation.y = k * 1.4;
      g.add(grp);
      regAnim(grp, 'sway', k * 1.6);
      makeInteractable(grp, '🐙 深海觸手怪', 'mushroom', '海底謎語：「餘數 (mod)」運算子常被用來判斷奇數、偶數或整除倍數喔！');
    });

    // 4. 熱帶椰子樹 (3D Palm Trees)
    const palmLeafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, emissive: 0x14532d, emissiveIntensity: 0.2, roughness: 0.65 });
    const coconutMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.8 });
    [[-37.9, 0.0, 5.5], [-32.4, 0.0, -7.2], [-21.3, 0.0, 3.8], [-14.7, 0.0, -6.2], [-5.7, 0.0, 3.5]].forEach(([x, y, z], k) => {
      const tree = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14 - i * 0.015, 0.18 - i * 0.015, 0.65, 7), signWoodMat);
        tr.position.set(i * 0.09, 0.3 + i * 0.56, 0);
        tr.rotation.z = -0.1;
        tree.add(tr);
      }
      for (let f = 0; f < 5; f++) {
        const angle = (f / 5) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.35, 5), palmLeafMat);
        frond.position.set(0.28 + Math.cos(angle) * 0.52, 2.32, Math.sin(angle) * 0.52);
        frond.rotation.order = 'YXZ';
        frond.rotation.y = -angle;
        frond.rotation.z = -Math.PI / 2.3;
        tree.add(frond);
      }
      [[0.22, 2.15, 0.14], [0.38, 2.15, -0.14]].forEach(([cx, cy, cz]) => {
        const nut = new THREE.Mesh(new THREE.SphereGeometry(0.14, 7, 7), coconutMat);
        nut.position.set(cx, cy, cz);
        tree.add(nut);
      });
      tree.position.set(x, y, z);
      tree.rotation.y = k * 1.15;
      g.add(tree);
    });

    // 5. 巨型珍珠蚌、沉船殘骸與珊瑚礁
    const clamMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 });
    const pearlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfde68a, emissiveIntensity: 0.45, roughness: 0.15 });
    [[-30.5, 0.0, -4.8], [-20.5, 0.0, -1.8]].forEach(([x, y, z], k) => {
      const clam = new THREE.Group();
      const btm = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.22, 12), clamMat);
      btm.position.y = 0.11;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.38, 0.18, 12), clamMat);
      top.position.set(0, 0.52, -0.35);
      top.rotation.x = -0.82;
      const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), pearlMat);
      pearl.position.set(0, 0.34, 0.05);
      clam.add(btm, top, pearl);
      clam.position.set(x, y, z);
      clam.rotation.y = k * 0.7 - 0.3;
      g.add(clam);
      makeInteractable(clam, '🐚 巨型珍珠蚌', 'chest', '閃亮珍珠提示：在群島區多練習雙向條件分支 (if-else) 與邏輯運算吧！');
    });

    // 沉船殘骸 (Shipwreck Bow & Broken Mast)
    {
      const ship = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 1.25), signWoodMat);
      hull.position.y = 0.12;
      hull.rotation.z = 0.22;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.35, 4), barkDarkMat);
      bow.rotation.z = -Math.PI / 2 + 0.22;
      bow.position.set(1.65, 0.48, 0);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.2, 7), barkDarkMat);
      mast.position.set(-0.2, 1.15, 0);
      mast.rotation.z = -0.25;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 1.35), mushStemMat);
      sail.position.set(-0.35, 1.45, 0);
      sail.rotation.z = -0.25;
      ship.add(hull, bow, mast, sail);
      ship.position.set(-27.0, -0.05, 9.2);
      ship.rotation.y = 0.35;
      g.add(ship);
    }

    // 珊瑚礁 (Coral Reefs)
    const coralPinkMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, emissive: 0xbe123c, emissiveIntensity: 0.28, roughness: 0.5 });
    const coralGoldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.22, roughness: 0.5 });
    const rockSeabedMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    [[-36.3, 0.0, -1.5], [-19.2, 0.0, 4.2], [-10.0, 0.0, -5.4]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const baseRock = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.32, 9), rockSeabedMat);
      baseRock.position.y = 0.12;
      grp.add(baseRock);
      [[-0.22, 0.42, 0.1, coralPinkMat, 0.2], [0.22, 0.55, -0.1, coralGoldMat, -0.25], [0.0, 0.48, 0.22, coralPinkMat, 0.12]].forEach(([cx, ch, cz, mat, rz]) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, ch * 1.4, 7), mat);
        b.position.set(cx, ch * 0.65, cz);
        b.rotation.z = rz;
        grp.add(b);
      });
      grp.position.set(x, y, z);
      grp.rotation.y = k * 1.3;
      g.add(grp);
    });

    // ===== REGION 2: ⚙️ 赤焰機巧城塞 Monsters & Props =====
    const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.65, roughness: 0.32 });
    const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const lavaGlowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf97316, emissiveIntensity: 0.95, roughness: 0.2 });

    // 1. 發條蒸汽機兵 (Clockwork Steam Automatons)
    [[7.8, 0.0, 2.5], [16.8, 0.0, -3.5], [32.5, 0.0, -2.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.85, 0.68), bronzeMat);
      torso.position.y = 0.76;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.44, 0.52), bronzeMat);
      head.position.y = 1.38;
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), lavaGlowMat);
      visor.position.set(0, 1.38, 0.26);
      const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.5, 8), darkIronMat);
      chimney.position.set(0.28, 1.72, -0.1);
      [-0.22, 0.22].forEach(lx => {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.36), darkIronMat);
        foot.position.set(lx, 0.17, 0);
        grp.add(foot);
      });
      [-0.56, 0.56].forEach(ax => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.65, 8), bronzeMat);
        arm.position.set(ax, 0.78, 0);
        grp.add(arm);
      });
      const windKey = new THREE.Group();
      windKey.position.set(0, 0.82, -0.46);
      const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.32, 6), goldMetalMat);
      keyShaft.rotation.x = Math.PI / 2;
      const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 14), goldMetalMat);
      keyRing.position.z = -0.2;
      windKey.add(keyShaft, keyRing);
      grp.userData.windKey = windKey;
      grp.add(torso, head, visor, chimney, windKey);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'clockwork', k * 1.4);
      makeInteractable(grp, '⚙️ 發條蒸汽機兵', 'clockwork', '滋滋～巢狀迴圈 (重複裡面放重複) 可以幫你快速建構九九乘法表與圖形陣列！');
    });

    // 2. 熔岩巨像 (Magma Golems)
    const basaltGolemMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85, metalness: 0.2 });
    [[17.5, 0.0, 4.5], [25.8, 0.0, -4.4], [40.5, 0.0, 0.8]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), basaltGolemMat);
      torso.scale.set(1.2, 1.15, 0.9);
      torso.position.y = 1.05;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lavaGlowMat);
      core.position.set(0, 1.08, 0.45);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.45, 0.5), basaltGolemMat);
      head.position.y = 1.85;
      addEyes(grp, 0.14, 1.88, 0.26, 0.07, new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      [-0.88, 0.88].forEach(fx => {
        const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), basaltGolemMat);
        fist.position.set(fx, 0.88, 0.18);
        grp.add(fist);
      });
      grp.add(torso, core, head);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'breathe', k * 1.8);
      makeInteractable(grp, '🔥 熔岩巨像', 'wyrm', '轟隆！遇到「清單 (List)」題目時，記得先執行「刪除清單的所有項目」再新增資料！');
    });

    // 3. 赤焰炸彈怪 (Clockwork Bomb-bots)
    const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    [[8.5, 0.0, -6.2], [24.2, 0.0, 5.2], [34.0, 0.0, 4.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.52, 14, 12), darkIronMat);
      body.position.y = 0.62;
      [-0.22, 0.22].forEach(fx => {
        const ft = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.34), bronzeMat);
        ft.position.set(fx, 0.1, 0.05);
        grp.add(ft);
      });
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 8), bronzeMat);
      collar.position.y = 1.15;
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 6), mushStemMat);
      fuse.position.set(0.06, 1.34, 0);
      fuse.rotation.z = -0.35;
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), lavaGlowMat);
      spark.position.set(0.14, 1.48, 0);
      addEyes(grp, 0.17, 0.68, 0.47, 0.07, redGlowMat);
      grp.add(body, collar, fuse, spark);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'slime', k * 1.5);
      makeInteractable(grp, '💣 赤焰炸彈怪', 'crab', '嗶嗶！小心「重複直到」忘記更新變數造成無窮迴圈 (TLE) 喔！');
    });

    // 4. 蒸汽管線閥門與熔爐 (Steam Pipe Valves & Magma Furnaces)
    const valveRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.4 });
    [[3.0, 0.0, -2.7], [14.4, 0.0, -11.4], [20.4, 0.0, -11.5], [37.0, 0.0, -10.6]].forEach(([x, y, z]) => {
      const grp = new THREE.Group();
      const cauldron = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.62, 0.9, 10), darkIronMat);
      cauldron.position.y = 0.45;
      const magmaPool = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 10), lavaGlowMat);
      magmaPool.position.y = 0.88;
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 8), bronzeMat);
      pipe.position.set(-0.92, 0.75, 0);
      const crossPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.7, 8), bronzeMat);
      crossPipe.rotation.z = Math.PI / 2;
      crossPipe.position.set(-0.58, 1.25, 0);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 6, 14), valveRedMat);
      wheel.position.set(-0.92, 1.52, 0.16);
      grp.add(cauldron, magmaPool, pipe, crossPipe, wheel);
      grp.position.set(x, y, z);
      g.add(grp);
    });

    // 5. 赤焰礦車與鐵砧 (Fire-Crystal Mine Carts & Forge Anvils)
    [[6.5, 0.0, 9.0], [21.8, 0.0, 11.4], [41.8, 0.0, 8.2]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const tub = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.56, 0.75), darkIronMat);
      tub.position.y = 0.42;
      [[-0.36, 0.36], [0.36, 0.36], [-0.36, -0.36], [0.36, -0.36]].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10), bronzeMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.15, wz);
        grp.add(wheel);
      });
      [[-0.25, 0.82, 0.1], [0.08, 0.9, -0.05], [0.3, 0.8, 0.12]].forEach(([ox, oy, oz]) => {
        const ore = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lavaGlowMat);
        ore.position.set(ox, oy, oz);
        grp.add(ore);
      });
      const anvil = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.36), basaltGolemMat);
      anvil.position.set(1.05, 0.19, 0.1);
      grp.add(tub, anvil);
      grp.position.set(x, y, z);
      grp.rotation.y = (k - 1) * 0.3;
      g.add(grp);
    });

    // ===== REGION 3: 🌌 蒼穹星界聖域 Monsters & Props =====
    const voidMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, emissive: 0x3b0764, emissiveIntensity: 0.45, roughness: 0.35 });
    const astralGoldMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.55, metalness: 0.7, roughness: 0.25 });

    // 1. 虛空魔眼觀測者 (Void Beholder Eyes)
    [[53.5, 0.65, -3.5], [69.5, 0.65, -2.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 14), voidMat);
      sphere.position.y = 0.75;
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), spotMat);
      sclera.position.set(0, 0.75, 0.48);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), lanternMat);
      pupil.position.set(0, 0.75, 0.72);
      const spinPart = new THREE.Group();
      spinPart.position.y = 0.75;
      const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 24), astralGoldMat);
      orbitRing.rotation.x = Math.PI / 2.2;
      spinPart.add(orbitRing);
      for (let e = 0; e < 4; e++) {
        const a = (e / 4) * Math.PI * 2;
        const miniOrb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), lanternMat);
        miniOrb.position.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95);
        spinPart.add(miniOrb);
      }
      grp.userData.spinPart = spinPart;
      grp.add(sphere, sclera, pupil, spinPart);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'hoverSpin', k * 2.0);
      makeInteractable(grp, '👁️ 虛空魔眼觀測者', 'wyrm', '凝視星海…雙指標或遞迴思維能幫你解開高階演算法迷宮！');
    });

    // 2. 奧術星靈守衛 (Arcane Sentinel Constructs)
    const arcaneMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.4 });
    [[61.5, 0.75, 0.5], [78.0, 0.75, -4.5]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), arcaneMat);
      torso.scale.set(0.85, 1.4, 0.85);
      torso.position.y = 0.95;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 20), astralGoldMat);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.95;
      const spinPart = new THREE.Group();
      spinPart.position.y = 0.95;
      for (let s = 0; s < 4; s++) {
        const a = (s / 4) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 4), astralGoldMat);
        blade.position.set(Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88);
        spinPart.add(blade);
      }
      grp.userData.spinPart = spinPart;
      grp.add(torso, halo, spinPart);
      grp.position.set(x, y, z);
      g.add(grp);
      regAnim(grp, 'hoverSpin', k * 1.7 + 0.8);
      makeInteractable(grp, '✨ 奧術星靈守衛', 'chest', '秩序即是力量！運用交換變數技巧 (temp) 完成排序演算法挑戰吧！');
    });

    // 3. 蒼穹星雲幼龍 (Cosmic Starlight Wyrm near A18-A20 summit)
    {
      const grp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), voidMat);
      body.scale.set(0.95, 0.85, 1.45);
      body.position.y = 0.75;
      const chestStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), arcaneMat);
      chestStar.position.set(0, 0.75, 0.65);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.72), voidMat);
      head.position.set(0, 1.15, 0.88);
      addEyes(grp, 0.18, 1.2, 1.24, 0.07, new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      [-0.18, 0.18].forEach((hx, idx) => {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 5), astralGoldMat);
        horn.position.set(hx, 1.5, 0.68);
        horn.rotation.x = -0.5;
        horn.rotation.z = idx === 0 ? 0.25 : -0.25;
        grp.add(horn);
      });
      const leftWing = new THREE.Group();
      leftWing.position.set(-0.45, 0.95, 0.0);
      const lwMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.45, 4), arcaneMat);
      lwMesh.rotation.z = Math.PI / 2;
      lwMesh.position.set(-0.68, 0.12, 0);
      leftWing.add(lwMesh);

      const rightWing = new THREE.Group();
      rightWing.position.set(0.45, 0.95, 0.0);
      const rwMesh = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.45, 4), arcaneMat);
      rwMesh.rotation.z = -Math.PI / 2;
      rwMesh.position.set(0.68, 0.12, 0);
      rightWing.add(rwMesh);

      const tailSegments = [];
      for (let tIdx = 0; tIdx < 4; tIdx++) {
        const ts = new THREE.Mesh(new THREE.SphereGeometry(0.28 - tIdx * 0.05, 8, 8), tIdx % 2 === 0 ? voidMat : arcaneMat);
        ts.position.set(0, 0.68 - tIdx * 0.06, -0.75 - tIdx * 0.42);
        grp.add(ts);
        tailSegments.push(ts);
      }

      grp.userData.leftWing = leftWing;
      grp.userData.rightWing = rightWing;
      grp.userData.tailSegments = tailSegments;
      grp.add(body, chestStar, head, leftWing, rightWing);
      grp.position.set(84.2, 1.2, 2.2);
      grp.rotation.y = -0.65;
      g.add(grp);
      regAnim(grp, 'wyrm', 0.5);
      makeInteractable(grp, '🐉 蒼穹星雲幼龍', 'wyrm', '吼嗚！這就是最後的星界聖域殿堂，集齊 80 道 AC 勝利旗幟登上傳說之巔吧！');
    }

    // 4. 浮空符文方尖碑與星象儀 (Rune Obelisks & Astrolabes)
    [[48.6, 0.0, 4.8], [60.2, 0.0, 10.8], [65.2, 0.0, -12.0], [77.0, 0.0, 11.3], [82.5, 0.0, 6.2]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      addAstralBase(grp);
      if (k % 2 === 0) {
        const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 2.2, 4), voidMat);
        obelisk.position.y = 1.1;
        const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), arcaneMat);
        cap.position.y = 2.48;
        grp.add(obelisk, cap);
      } else {
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 0.55, 8), voidMat);
        ped.position.y = 0.28;
        const astrolabe = new THREE.Group();
        astrolabe.position.y = 1.25;
        const outerR = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 22), astralGoldMat);
        const innerR = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 8, 18), arcaneMat);
        innerR.rotation.x = Math.PI / 2.2;
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), astralGoldMat);
        astrolabe.add(outerR, innerR, star);
        grp.userData.spinPart = astrolabe;
        grp.add(ped, astrolabe);
        regAnim(grp, 'hoverSpin', k * 1.3);
      }
      g.add(grp);
    });

    // 5. 懸浮魔導書台與星界拱門 (Floating Grimoire Lecterns & Starlight Portal Arches)
    const bookCoverMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.35 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfacc15, emissiveIntensity: 0.55 });
    [[54.0, 0.0, 6.5], [69.6, 0.0, 3.8], [77.7, 0.0, -8.2]].forEach(([x, y, z], k) => {
      const grp = new THREE.Group();
      addAstralBase(grp);
      if (k % 2 === 0) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.95, 8), voidMat);
        pillar.position.y = 0.48;
        const cover = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.55), bookCoverMat);
        cover.position.set(0, 1.05, 0.05);
        cover.rotation.x = 0.32;
        const pages = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.09, 0.46), pageMat);
        pages.position.set(0, 1.1, 0.05);
        pages.rotation.x = 0.32;
        grp.add(pillar, cover, pages);
      } else {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.14, 8, 20, Math.PI), astralGoldMat);
        arch.position.y = 1.05;
        [-0.95, 0.95].forEach(px => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 1.05, 8), voidMat);
          col.position.set(px, 0.52, 0);
          grp.add(col);
        });
        const portalField = new THREE.Mesh(
          new THREE.CircleGeometry(0.84, 18),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
        );
        portalField.position.y = 1.0;
        grp.add(arch, portalField);
      }
      grp.position.set(x, y, z);
      grp.rotation.y = (k - 1) * 0.35;
      g.add(grp);
      makeInteractable(
        grp,
        k % 2 === 0 ? '📖 懸浮魔導書台' : '🌀 星界傳送拱門',
        'chest',
        k % 2 === 0
          ? '書頁秘錄：若在電腦使用 Scratch 3.0 離線版作答，記得儲存成 .sb3 再上傳評測！'
          : '星界傳送門低鳴著：每次突破難關後，不妨去英雄榜看看全校排名變化！'
      );
    });
  }

  function buildHero3D() {
    const hero = new THREE.Group();

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.08, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 0.95 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.12;
    hero.add(ring);
    state3d.heroParts.ring = ring;

    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 1.35, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.55 })
    );
    body.position.y = 0.78;
    hero.add(body);

    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.14, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.35 })
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.32;
    hero.add(scarf);

    const catMat = new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.45 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 14), catMat);
    head.position.y = 1.78;
    hero.add(head);

    [-0.3, 0.3].forEach((ex, idx) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 4), catMat);
      ear.position.set(ex, 2.22, 0);
      ear.rotation.z = idx === 0 ? 0.28 : -0.28;
      hero.add(ear);
    });

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    [-0.18, 0.18].forEach(ex => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
      eye.position.set(ex, 1.82, 0.45);
      hero.add(eye);
    });

    const hatMat = new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.45 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.78, 0.09, 16), hatMat);
    brim.position.y = 2.18;
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.95, 14), hatMat);
    hatCone.position.y = 2.66;
    const hatGold = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.8 })
    );
    hatGold.position.y = 3.22;
    hero.add(brim, hatCone, hatGold);

    const staff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x92400e })
    );
    staff.position.set(0.68, 1.15, 0.2);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x38bdf8, emissiveIntensity: 1.0 })
    );
    orb.position.set(0.68, 2.25, 0.2);
    hero.add(staff, orb);
    state3d.heroParts.orb = orb;

    state3d.heroGroup = hero;
    state3d.scene.add(hero);
  }

  function rebuildPathsAndNodes() {
    state3d.pathGroup.clear();
    state3d.nodesGroup.clear();
    state3d.nodeMeshes = [];
    state3d.animatedFlags = [];

    const nodes = state3d.nodesData;
    if (!nodes.length) return;

    const worldPositions = nodes.map(n => {
      const v = toWorldPos(n);
      n.worldPos = v;
      return v;
    });

    const clearedMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4
    });
    const pendingMat = new THREE.MeshStandardMaterial({
      color: 0xd6be8a, roughness: 0.75, metalness: 0.1
    });

    for (let i = 0; i < worldPositions.length - 1; i++) {
      const a = worldPositions[i].clone();
      const b = worldPositions[i + 1].clone();
      a.y = 0.08;
      b.y = 0.08;
      const mid = a.clone().lerp(b, 0.5);
      const isBridge = nodes[i].zone !== nodes[i + 1].zone;
      mid.y += isBridge ? 0.22 : 0.05;
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const isAc = nodes[i].problem.userBestVerdict === 'AC';
      const tubeGeo = new THREE.TubeGeometry(curve, 10, isAc ? 0.10 : 0.06, 8, false);
      const mesh = new THREE.Mesh(tubeGeo, isAc ? clearedMat : pendingMat);
      state3d.pathGroup.add(mesh);
    }

    const flagGeo = createSharedFlagGeometry();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 });
    const finialMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.45 });
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5, side: THREE.DoubleSide
    });

    nodes.forEach((n, idx) => {
      const p = n.problem;
      const isAc = p.userBestVerdict === 'AC';
      const isTry = p.userBestVerdict === 'ATTEMPTED';
      const isCur = idx === state3d.selectedIndex;
      const pos = n.worldPos;

      const nodeGroup = new THREE.Group();
      nodeGroup.position.copy(pos);

      const radius = n.isBoss ? 1.28 : 0.92;
      const pedColor = isAc ? 0x10b981 : isTry ? 0xf59e0b : (n.isBoss ? 0xd97706 : 0x334155);
      const pedEmissive = isAc ? 0x059669 : isCur ? 0x0284c7 : 0x000000;
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.15, 0.34, 16),
        new THREE.MeshStandardMaterial({
          color: pedColor,
          emissive: pedEmissive,
          emissiveIntensity: isAc ? 0.55 : (isCur ? 0.5 : 0.12),
          roughness: 0.35
        })
      );
      ped.userData.stageIndex = idx;
      nodeGroup.add(ped);
      state3d.nodeMeshes.push(ped);

      const ringColor = isCur ? 0x38bdf8 : isAc ? 0xfde047 : 0xe2d3a8;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius * 0.95, 0.08, 8, 24),
        new THREE.MeshStandardMaterial({ color: ringColor, emissive: ringColor, emissiveIntensity: isCur || isAc ? 0.7 : 0.22 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.18;
      ring.userData.stageIndex = idx;
      nodeGroup.add(ring);

      if (n.isBoss) {
        const crown = new THREE.Mesh(
          new THREE.ConeGeometry(0.48, 0.95, 6),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.4 })
        );
        crown.position.set(-0.55, 0.7, -0.35);
        crown.userData.stageIndex = idx;
        nodeGroup.add(crown);
      }

      // 3D Flagpole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.9, 8), poleMat);
      pole.position.set(radius * 0.65, 1.05, -0.2);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), finialMat);
      finial.position.set(radius * 0.65, 2.04, -0.2);
      nodeGroup.add(pole, finial);

      if (isAc) {
        const flagMesh = new THREE.Mesh(flagGeo, flagMat);
        flagMesh.position.set(radius * 0.65, 1.56, -0.2);
        flagMesh.userData.phase = idx * 0.7;
        nodeGroup.add(flagMesh);
        state3d.animatedFlags.push(flagMesh);
      }

      state3d.nodesGroup.add(nodeGroup);
    });
  }

  function renderOverlayBadges() {
    const container = state3d.overlayEl;
    if (!container) return;

    container.innerHTML = state3d.nodesData.map((n, idx) => {
      const p = n.problem;
      const isAc = p.userBestVerdict === 'AC';
      const isTry = p.userBestVerdict === 'ATTEMPTED';
      const isCur = idx === state3d.selectedIndex;
      const cls = [
        'map-node-3d-label',
        n.isBoss ? 'is-boss' : '',
        isAc ? 'is-ac' : isTry ? 'is-try' : '',
        isCur ? 'is-cur' : ''
      ].filter(Boolean).join(' ');
      const badgeIcon = isAc ? '🚩' : (n.isBoss ? '🏰' : '');
      return `
        <div class="${cls}" data-idx="${idx}" onclick="onMapNodeClick(${idx})">
          <span class="lbl-code">${badgeIcon}${escapeText(p.code)}</span>
          <div class="node-hover-tip">${escapeText(p.code)} ${escapeText(p.title)}</div>
        </div>
      `;
    }).join('');

    state3d.overlayNodes = Array.from(container.querySelectorAll('.map-node-3d-label'));
  }

  function escapeText(s) {
    return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }

  function updateOverlayProjections() {
    if (!state3d.camera || !state3d.viewportEl) return;
    const w = state3d.viewportEl.clientWidth;
    const h = state3d.viewportEl.clientHeight;
    if (!w || !h) return;

    const proj = new THREE.Vector3();
    for (let i = 0; i < state3d.nodesData.length; i++) {
      const n = state3d.nodesData[i];
      const el = state3d.overlayNodes[i];
      if (!n?.worldPos || !el) continue;

      proj.set(n.worldPos.x, n.worldPos.y - 0.15, n.worldPos.z + 1.0);
      proj.project(state3d.camera);

      if (proj.z > 1 || proj.x < -1.06 || proj.x > 1.06 || proj.y < -1.06 || proj.y > 1.06) {
        el.style.display = 'none';
      } else {
        const sx = (proj.x * 0.5 + 0.5) * w;
        const sy = (-proj.y * 0.5 + 0.5) * h;
        el.style.display = 'flex';
        el.style.left = `${sx.toFixed(1)}px`;
        el.style.top = `${sy.toFixed(1)}px`;
      }
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!state3d.renderer || !state3d.scene || !state3d.camera) return;

    const t = state3d.clock.getElapsedTime();

    state3d.currentTarget.lerp(state3d.desiredTarget, 0.09);
    state3d.radius += (state3d.desiredRadius - state3d.radius) * 0.09;
    state3d.azimuth += (state3d.desiredAzimuth - state3d.azimuth) * 0.09;
    state3d.polar += (state3d.desiredPolar - state3d.polar) * 0.09;

    const sinP = Math.sin(state3d.polar);
    const cosP = Math.cos(state3d.polar);
    state3d.camera.position.set(
      state3d.currentTarget.x + state3d.radius * sinP * Math.sin(state3d.azimuth),
      state3d.currentTarget.y + state3d.radius * cosP,
      state3d.currentTarget.z + state3d.radius * sinP * Math.cos(state3d.azimuth)
    );
    state3d.camera.lookAt(state3d.currentTarget);

    if (state3d.heroGroup) {
      if (state3d.heroMove) {
        const m = state3d.heroMove;
        const p = Math.min(1, (performance.now() - m.startTime) / m.duration);
        state3d.heroPos.lerpVectors(m.fromPos, m.toPos, p);
        const arc = Math.sin(p * Math.PI) * 1.2;
        state3d.heroGroup.position.set(state3d.heroPos.x, state3d.heroPos.y + 0.18 + arc, state3d.heroPos.z);
        if (p >= 1) state3d.heroMove = null;
      } else {
        state3d.heroGroup.position.set(
          state3d.heroPos.x,
          state3d.heroPos.y + 0.18 + Math.sin(t * 2.6) * 0.10,
          state3d.heroPos.z
        );
      }
      if (state3d.heroParts.ring) state3d.heroParts.ring.rotation.z = t * 1.4;
      if (state3d.heroParts.orb) state3d.heroParts.orb.scale.setScalar(1 + Math.sin(t * 4) * 0.12);
    }

    for (const gear of state3d.animatedGears) {
      gear.rotation.z += (gear.userData.speed || 0.4) * 0.016;
    }
    for (const cry of state3d.animatedCrystals) {
      cry.rotation.y = t * 0.9 + cry.userData.phase;
      cry.position.y = cry.userData.baseY + Math.sin(t * 2 + cry.userData.phase) * 0.45;
    }
    for (const flag of state3d.animatedFlags) {
      flag.rotation.y = Math.sin(t * 4.5 + flag.userData.phase) * 0.25;
    }
    if (state3d.starField) {
      state3d.starField.rotation.y = Math.sin(t * 0.04) * 0.03;
    }

    if (state3d.oceanMesh) {
      if (state3d.oceanMesh.material.map) {
        state3d.oceanMesh.material.map.offset.x = t * 0.045;
        state3d.oceanMesh.material.map.offset.y = Math.sin(t * 0.5) * 0.025;
      }
      const posAttr = state3d.oceanMesh.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        posAttr.setZ(i, Math.sin(vx * 0.16 + t * 2.4) * 0.11 + Math.cos(vy * 0.22 + t * 1.9) * 0.08);
      }
      posAttr.needsUpdate = true;
      state3d.oceanMesh.geometry.computeVertexNormals();
    }

    if (state3d.oceanFoamMesh) {
      if (state3d.oceanFoamMesh.material.map) {
        state3d.oceanFoamMesh.material.map.offset.x = -t * 0.032;
        state3d.oceanFoamMesh.material.map.offset.y = t * 0.022;
      }
      state3d.oceanFoamMesh.material.opacity = 0.58 + Math.sin(t * 2.2) * 0.14;
    }

    for (const surf of state3d.shoreSurfMeshes) {
      const lap = Math.sin(t * 2.2 - surf.userData.ringIdx * 1.4);
      surf.scale.set(1.0 + lap * 0.008, 1.0 + lap * 0.008, 1);
      surf.position.z = lap * 0.18;
      surf.material.opacity = 0.45 + Math.max(0, lap) * 0.45;
    }

    for (const wave of state3d.animatedWaves) {
      const cyc = (t * 0.65 + wave.userData.phase) % 1;
      const arch = Math.sin(cyc * Math.PI);
      wave.position.x = wave.userData.baseX + wave.userData.dirX * cyc * 1.8;
      wave.position.z = wave.userData.baseZ + wave.userData.dirZ * cyc * 1.8;
      wave.scale.set(0.65 + arch * 0.55, 0.65 + arch * 0.55, 1);
      wave.material.opacity = arch * 0.82;
    }

    for (const streak of state3d.riverStreaks) {
      const u = (streak.userData.progress + t * streak.userData.speed) % 1;
      const pt = streak.userData.curve.getPointAt(u);
      const tan = streak.userData.curve.getTangentAt(u);
      streak.position.set(pt.x + streak.userData.lateral, 0.032, pt.z);
      streak.rotation.y = Math.atan2(-tan.z, tan.x);
      streak.material.opacity = Math.sin(u * Math.PI) * 0.85;
    }

    for (const ring of state3d.lakeRipples) {
      const p = (t * 0.45 + ring.userData.phase) % 1;
      ring.scale.setScalar(0.5 + p * 4.2);
      ring.material.opacity = (1 - p) * 0.65;
    }

    for (const cloud of state3d.clouds) {
      cloud.position.x += cloud.userData.speed * 0.016;
      if (cloud.position.x > 115) cloud.position.x = -115;
      cloud.position.z = cloud.userData.baseZ + Math.sin(t * 0.25 + cloud.userData.phase) * 0.8;
      cloud.material.opacity = cloud.userData.baseOpacity * (0.85 + Math.sin(t * 0.8 + cloud.userData.phase) * 0.15);
    }

    state3d.animatedMonsters.forEach(m => {
      const tp = m.userData.animType;
      const ph = m.userData.phase || 0;
      const by = m.userData.baseY ?? m.position.y;
      if (tp === 'slime') {
        const hop = Math.max(0, Math.sin(t * 3.2 + ph));
        m.position.y = by + hop * 0.35;
        m.rotation.y = m.userData.baseRotY ?? 0;
        m.scale.set(1 - hop * 0.1, 1 + hop * 0.22, 1 - hop * 0.1);
      } else if (tp === 'wobble') {
        m.rotation.z = Math.sin(t * 3.0 + ph) * 0.14;
        m.rotation.y = m.userData.baseRotY ?? 0;
        m.position.y = by + Math.abs(Math.sin(t * 3.0 + ph)) * 0.14;
      } else if (tp === 'crab') {
        const sc = Math.sin(t * 2.1 + ph);
        m.position.x = (m.userData.baseX ?? m.position.x) + sc * 0.32;
        m.position.y = by;
        m.rotation.y = (m.userData.baseRotY ?? 0) + sc * 0.18;
      } else if (tp === 'hoverSpin') {
        m.position.y = by + Math.sin(t * 2.2 + ph) * 0.26;
        m.rotation.y = (m.userData.baseRotY ?? 0) + Math.sin(t * 0.9 + ph) * 0.3;
        if (m.userData.spinPart) {
          m.userData.spinPart.rotation.y = t * 1.8 + ph;
          m.userData.spinPart.rotation.z = Math.sin(t * 1.4 + ph) * 0.35;
        }
      } else if (tp === 'sway') {
        m.position.y = by;
        m.rotation.y = m.userData.baseRotY ?? 0;
        m.rotation.z = Math.sin(t * 2.2 + ph) * 0.16;
        m.rotation.x = Math.cos(t * 1.7 + ph) * 0.12;
      } else if (tp === 'clockwork') {
        m.position.y = by + Math.abs(Math.sin(t * 4.2 + ph)) * 0.08;
        m.rotation.y = m.userData.baseRotY ?? 0;
        if (m.userData.windKey) {
          m.userData.windKey.rotation.z = t * 3.4 + ph;
        }
      } else if (tp === 'breathe') {
        const br = Math.sin(t * 2.1 + ph) * 0.07;
        m.position.y = by;
        m.rotation.y = m.userData.baseRotY ?? 0;
        m.scale.set(1 - br * 0.4, 1 + br, 1 - br * 0.4);
      } else if (tp === 'wyrm') {
        m.position.y = by + Math.sin(t * 2.4 + ph) * 0.32;
        m.rotation.y = (m.userData.baseRotY ?? 0) + Math.sin(t * 1.1 + ph) * 0.18;
        const flap = Math.sin(t * 4.5 + ph) * 0.38;
        if (m.userData.leftWing) m.userData.leftWing.rotation.z = flap + 0.25;
        if (m.userData.rightWing) m.userData.rightWing.rotation.z = -flap - 0.25;
        if (m.userData.tailSegments) {
          m.userData.tailSegments.forEach((seg, idx) => {
            seg.position.x = Math.sin(t * 4.0 + ph - idx * 0.7) * 0.22;
          });
        }
      } else if (tp === 'static') {
        m.position.y = by;
        m.rotation.y = m.userData.baseRotY ?? 0;
      }

      if (m.userData.pokeTime) {
        const elapsed = performance.now() - m.userData.pokeTime;
        if (elapsed < 650) {
          const p = elapsed / 650;
          m.position.y += Math.sin(p * Math.PI) * 1.15;
          m.rotation.y += p * Math.PI * 2;
        } else {
          m.userData.pokeTime = 0;
        }
      }
    });

    state3d.renderer.render(state3d.scene, state3d.camera);
    updateOverlayProjections();
  }

  function handleResize() {
    if (!state3d.renderer || !state3d.camera || !state3d.viewportEl) return;
    const w = state3d.viewportEl.clientWidth;
    const h = state3d.viewportEl.clientHeight;
    if (!w || !h) return;
    state3d.camera.aspect = w / h;
    state3d.camera.updateProjectionMatrix();
    state3d.renderer.setSize(w, h);
  }

  function bindEvents(canvasEl) {
    let dragging = false;
    let orbitDrag = false;
    let prevX = 0;
    let prevY = 0;
    let totalMove = 0;

    canvasEl.addEventListener('contextmenu', e => e.preventDefault());

    canvasEl.addEventListener('mousedown', e => {
      dragging = true;
      orbitDrag = e.button === 2 || e.shiftKey;
      prevX = e.clientX;
      prevY = e.clientY;
      totalMove = 0;
    });

    window.addEventListener('mouseup', e => {
      if (!dragging) return;
      const wasClick = totalMove < 6 && e.target === canvasEl;
      dragging = false;
      if (wasClick) {
        const rect = canvasEl.getBoundingClientRect();
        state3d.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        state3d.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        state3d.raycaster.setFromCamera(state3d.pointer, state3d.camera);
        const hits = state3d.raycaster.intersectObjects(state3d.nodeMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.stageIndex;
          if (typeof idx === 'number' && typeof window.onMapNodeClick === 'function') {
            window.onMapNodeClick(idx);
          }
        } else {
          const npcHits = state3d.raycaster.intersectObjects(state3d.interactableMeshes, false);
          if (npcHits.length > 0) {
            const grp = npcHits[0].object.userData.npcGroup;
            if (grp) triggerNpcPoke(grp);
          }
        }
      }
    });

    window.addEventListener('mousemove', e => {
      if (!dragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      totalMove += Math.abs(dx) + Math.abs(dy);
      prevX = e.clientX;
      prevY = e.clientY;

      if (orbitDrag) {
        state3d.desiredAzimuth -= dx * 0.006;
        state3d.desiredPolar = Math.max(0.32, Math.min(1.32, state3d.desiredPolar - dy * 0.005));
      } else {
        const panScale = state3d.radius * 0.0022;
        const cosA = Math.cos(state3d.azimuth);
        const sinA = Math.sin(state3d.azimuth);
        state3d.desiredTarget.x = Math.max(-92, Math.min(92, state3d.desiredTarget.x - (dx * cosA + dy * sinA) * panScale));
        state3d.desiredTarget.z = Math.max(-22, Math.min(22, state3d.desiredTarget.z - (-dx * sinA + dy * cosA) * panScale));
      }
      if (typeof window.syncMinimapFrom3D === 'function') window.syncMinimapFrom3D();
    });

    canvasEl.addEventListener('wheel', e => {
      e.preventDefault();
      state3d.desiredRadius = Math.max(12, Math.min(130, state3d.desiredRadius + e.deltaY * 0.025));
      if (typeof window.syncMinimapFrom3D === 'function') window.syncMinimapFrom3D();
    }, { passive: false });

    window.addEventListener('resize', handleResize);
  }

  window.ScratchWorld3D = {
    init(viewportEl, overlayEl) {
      if (state3d.initialized) {
        handleResize();
        return true;
      }
      const container = document.getElementById('world-3d-container');
      if (!container || !viewportEl) return false;

      state3d.viewportEl = viewportEl;
      state3d.overlayEl = overlayEl;

      try {
        const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(viewportEl.clientWidth || 1000, viewportEl.clientHeight || 590);
        container.innerHTML = '';
        container.appendChild(renderer.domElement);
        state3d.renderer = renderer;
      } catch (err) {
        console.error('WebGL initialization failed:', err);
        container.innerHTML = `<div style="color:#fff;padding:40px;text-align:center;">您的瀏覽器未啟用 WebGL 3D 加速，請改用「📋 題庫卡片列表 (80)」模式挑戰！</div>`;
        return false;
      }

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0d3b66);
      scene.fog = new THREE.FogExp2(0x0d3b66, 0.0028);
      state3d.scene = scene;

      const w = viewportEl.clientWidth || 1000;
      const h = viewportEl.clientHeight || 590;
      state3d.camera = new THREE.PerspectiveCamera(45, w / h, 0.5, 420);

      const hemi = new THREE.HemisphereLight(0xfffbeb, 0x334155, 0.95);
      scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfffdf5, 1.05);
      sun.position.set(35, 65, 45);
      scene.add(sun);

      [[-67, 8, 0, 0x34d399], [-22, 8, 0, 0x22d3ee], [22, 10, 0, 0xf97316], [68, 14, 0, 0xa855f7]].forEach(([lx, ly, lz, col]) => {
        const pt = new THREE.PointLight(col, 0.6, 55);
        pt.position.set(lx, ly, lz);
        scene.add(pt);
      });

      scene.add(state3d.biomeGroup);
      scene.add(state3d.landmarkGroup);
      scene.add(state3d.pathGroup);
      scene.add(state3d.nodesGroup);

      buildBiomes();
      buildHero3D();
      bindEvents(state3d.renderer.domElement);

      state3d.initialized = true;
      animate();
      return true;
    },

    updateWorld(nodes, selectedIndex) {
      state3d.nodesData = nodes || [];
      state3d.selectedIndex = Math.max(0, Math.min(state3d.nodesData.length - 1, selectedIndex || 0));
      refreshGroundTexture();
      rebuildPathsAndNodes();
      renderOverlayBadges();

      const sel = state3d.nodesData[state3d.selectedIndex];
      if (sel?.worldPos && state3d.heroGroup) {
        state3d.heroPos.copy(sel.worldPos);
        state3d.heroGroup.position.set(sel.worldPos.x, sel.worldPos.y + 0.18, sel.worldPos.z);
        state3d.desiredTarget.copy(sel.worldPos).add(new THREE.Vector3(0, 0.6, 0));
        state3d.currentTarget.copy(state3d.desiredTarget);
      }
    },

    moveHeroTo(idx, animateMove = true) {
      const n = state3d.nodesData[idx];
      if (!n?.worldPos) return;
      state3d.selectedIndex = idx;

      state3d.overlayNodes.forEach((el, i) => el.classList.toggle('is-cur', i === idx));

      const targetPos = n.worldPos.clone();
      if (state3d.heroGroup) {
        const dx = targetPos.x - state3d.heroPos.x;
        const dz = targetPos.z - state3d.heroPos.z;
        if (Math.abs(dx) + Math.abs(dz) > 0.05) {
          state3d.heroGroup.rotation.y = Math.atan2(dx, dz);
        }
        if (animateMove) {
          state3d.heroMove = {
            fromPos: state3d.heroPos.clone(),
            toPos: targetPos,
            startTime: performance.now(),
            duration: 240
          };
        } else {
          state3d.heroPos.copy(targetPos);
          state3d.heroMove = null;
        }
      }

      if (!state3d.isOverview) {
        state3d.desiredTarget.set(targetPos.x, targetPos.y + 0.8, targetPos.z);
      }
    },

    panToWorldX(worldX, targetY = 1.6) {
      state3d.isOverview = false;
      state3d.desiredTarget.set(Math.max(-88, Math.min(88, worldX)), targetY, 0);
      state3d.desiredRadius = 25;
      state3d.desiredPolar = 0.88;
    },

    panToZone(zoneIdx) {
      state3d.isOverview = false;
      const centers = [-67.5, -22.5, 22.5, 67.5];
      const heights = [0.6, 0.6, 0.6, 0.6];
      state3d.desiredTarget.set(centers[zoneIdx] ?? 0, heights[zoneIdx] ?? 0.6, 0);
      state3d.desiredRadius = 32;
      state3d.desiredPolar = 0.82;
      state3d.desiredAzimuth = 0.10;
    },

    focusHero() {
      state3d.isOverview = false;
      const n = state3d.nodesData[state3d.selectedIndex];
      if (n?.worldPos) {
        state3d.desiredTarget.set(n.worldPos.x, n.worldPos.y + 0.6, n.worldPos.z);
      }
      state3d.desiredRadius = 24;
      state3d.desiredPolar = 0.82;
    },

    toggleOverview() {
      if (!state3d.isOverview) {
        state3d.savedView = {
          target: state3d.desiredTarget.clone(),
          radius: state3d.desiredRadius,
          polar: state3d.desiredPolar,
          azimuth: state3d.desiredAzimuth
        };
        state3d.isOverview = true;
        state3d.desiredTarget.set(0, 2.5, 0);
        state3d.desiredRadius = 114;
        state3d.desiredPolar = 0.94;
        state3d.desiredAzimuth = 0.12;
      } else {
        state3d.isOverview = false;
        if (state3d.savedView) {
          state3d.desiredTarget.copy(state3d.savedView.target);
          state3d.desiredRadius = state3d.savedView.radius;
          state3d.desiredPolar = state3d.savedView.polar;
          state3d.desiredAzimuth = state3d.savedView.azimuth;
        } else {
          this.focusHero();
        }
      }
      return state3d.isOverview;
    },

    orbitBy(dAzimuth, dPolar) {
      state3d.desiredAzimuth += dAzimuth;
      state3d.desiredPolar = Math.max(0.32, Math.min(1.32, state3d.desiredPolar + dPolar));
    },

    zoomBy(dRadius) {
      state3d.desiredRadius = Math.max(12, Math.min(130, state3d.desiredRadius + dRadius));
    },

    resetAngle() {
      state3d.desiredAzimuth = 0.10;
      state3d.desiredPolar = 0.82;
      state3d.desiredRadius = 25;
      this.focusHero();
    },

    getNormalizedCameraWindow() {
      const worldX = state3d.desiredTarget.x;
      const centerRatio = (worldX + 90) / 180;
      const widthRatio = Math.min(1, (state3d.desiredRadius * 1.15) / 180);
      return {
        centerRatio: Math.max(0, Math.min(1, centerRatio)),
        widthRatio,
        zone: Math.max(0, Math.min(3, Math.floor(((worldX + 90) / 180) * 4)))
      };
    },

    pokeRandomMonster() {
      if (!state3d.npcGroups.length) return;
      const cx = state3d.currentTarget.x;
      const sorted = [...state3d.npcGroups].sort((a, b) => Math.abs(a.position.x - cx) - Math.abs(b.position.x - cx));
      const pool = sorted.slice(0, Math.min(4, sorted.length));
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (pick) triggerNpcPoke(pick);
    },

    resize: handleResize
  };
})();
