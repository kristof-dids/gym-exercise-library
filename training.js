/* The planner references exercises by name so library weights stay shared. */
const Training = (() => {
  const key = 'exlib-training-v1';
  const read = () => {
    try { return JSON.parse(localStorage.getItem(key)) || {}; }
    catch { return {}; }
  };
  const stored = read();
  const model = {
    saved:stored.saved || {}, cycle:stored.cycle || 0, tests:stored.tests || {},
    balance:stored.balance || {}, balanceArchive:stored.balanceArchive || {},
    minutes:60, sets:4, equipment:'all', groups:['chest','lats','legs'],
    focus:true, drafts:{}, test:'row', method:'submax', testMode:'sides', pair:'chest-shoulders', notice:''
  };
  const L = (en,nl) => state.lang === 'nl' ? nl : en;
  const save = () => {
    try {
      localStorage.setItem(key,JSON.stringify({saved:model.saved,cycle:model.cycle,tests:model.tests,balance:model.balance,balanceArchive:model.balanceArchive}));
      return true;
    } catch { return false; }
  };
  const tabs = () => [['',L('Library','Bibliotheek')],['workout',L('Build a workout','Training samenstellen')],['weekly',L('Twice a week','Tweemaal per week')],['strength',L('Strength test','Krachttest')]];
  const sessions = [
    ['chest','lats','legs','glutes','shoulders','biceps','calves'],
    ['chest','trapezius','legs','glutes','triceps','abs','lower-back','forearms']
  ];
  const anchors = {
    chest:['Dumbbell Bench Press','Machine Chest Press','Push-Up','Incline Dumbbell Press','Incline Push-Up'],
    lats:['Lat Pulldown','Single-Arm Dumbbell Row','Close-Grip Pulldown'],
    trapezius:['Seated Cable Row','Chest-Supported Dumbbell Row','T-Bar Row'],
    legs:['Leg Press','Goblet Squat','Bodyweight Squat','Hack Squat (Machine)'],
    glutes:['Dumbbell Hip Thrust','Glute Bridge','Barbell Hip Thrust','Single-Leg Glute Bridge'],
    shoulders:['Dumbbell Shoulder Press','Machine Shoulder Press','Arnold Press','Lateral Raise Machine'],
    'lower-back':['Bird Dog','Back Extension Machine','45-Degree Back Extension'],
    biceps:['Cable Curl','Hammer Curl','Machine Biceps Curl','Incline Dumbbell Curl'],
    triceps:['Cable Triceps Pushdown','Seated Dip Machine','Rope Overhead Cable Extension'],
    abs:['Dead Bug','Pallof Press','Abdominal Crunch Machine','Plank'],
    calves:['Standing Calf Raise','Seated Calf Raise','Dumbbell Calf Raise'],
    forearms:['Dumbbell Wrist Curl','Farmer’s Carry','Cable Reverse Wrist Curl']
  };
  const benchmarks = {
    row:{name:'Single-Arm Dumbbell Row',group:'lats'},
    press:{name:'Single-Arm Dumbbell Press',group:'shoulders'},
    legs:{name:'Bulgarian Split Squat',group:'legs'},
    curls:{name:'Dumbbell Preacher Curl',group:'biceps'},
    calf:{name:'Single-Leg Seated Calf Raise',group:'calves'}
  };
  const balancePairs = {
    'chest-shoulders':[
      {label:['Chest','Borst'],group:'chest',name:'Machine Chest Press'},
      {label:['Shoulders','Schouders'],group:'shoulders',name:'Machine Shoulder Press'}
    ],
    'back-core':[
      {label:['Lower back','Onderrug'],group:'lower-back',name:'Back Extension Machine'},
      {label:['Abs','Buik'],group:'abs',name:'Abdominal Crunch Machine'}
    ],
    'quads-hamstrings':[
      {label:['Quadriceps','Quadriceps'],group:'legs',name:'Leg Extension'},
      {label:['Hamstrings','Hamstrings'],group:'legs',name:'Seated Leg Curl'}
    ]
  };
  const targetLabel = target => L(...target.label);
  const pairLabel = pair => pair.map(targetLabel).join(' – ');
  const byName = name => EXERCISES.find(ex => ex.name === name);
  const upper = id => ['chest','lats','trapezius','shoulders','biceps','triceps','forearms'].includes(id);
  const groupLabel = id => groupName(groupById(id));
  const warmup = 8;
  const minutesFor = row => Math.ceil(1.5 + row.sets * (row.unilateral ? 1.5 : .6) + (row.sets - 1) * row.rest / 60);
  const estimate = rows => warmup + rows.reduce((total,row) => total + minutesFor(row),0);
  function exercisePool(group, used, rejected, equipment){
    const candidates = EXERCISES.filter(ex => belongsToGroup(ex,group)
      && !used.has(ex.name) && !rejected.includes(ex.name)
      && (equipment === 'all' || equipment === ex.equipment)
      && ex.name !== 'Behind-the-Neck Lat Pulldown');
    const preferred = (anchors[group] || []).map(byName).filter(ex => candidates.includes(ex));
    return [...preferred,...candidates.filter(ex=>!preferred.includes(ex))];
  }
  function choose(group, used, rejected, equipment, offset){
    const candidates=exercisePool(group,used,rejected,equipment);
    const preferred=candidates.filter(ex=>anchors[group]?.includes(ex.name));
    const pool=preferred.length?preferred:candidates;
    return pool[offset % (pool.length || 1)];
  }
  function prescribe(ex,group,sets){
    const hold = /plank|\bhold\b|\bhang\b|carry/i.test(ex.name) && ex.name !== 'Mountain Climbers';
    const unilateral = /single[- ](arm|leg)|one[- ]leg|alternating|split squat|lunge|step[- ]?up|step[- ]?down|bird dog|side plank|suitcase|renegade|gorilla|concentration curl|dumbbell preacher curl/i.test(ex.name);
    const compound = ['chest','lats','trapezius','legs','glutes','shoulders'].includes(group)
      && anchors[group]?.includes(ex.name) && !/raise/i.test(ex.name);
    return {name:ex.name,group,sets,hold,unilateral,reps:hold?'20–30':sets===4||compound?'8':'8–12',rest:compound?120:75};
  }
  function balanceResult(history){
    if(history.length<2) return null;
    const baseline=history.at(-1);
    const progress = test => [test.first/baseline.first-1,test.second/baseline.second-1].map(value=>100*value);
    const changes=progress(history[0]);
    const gap=changes[0]-changes[1];
    const previous=history.length>=3 ? progress(history[1]) : null;
    const previousGap=previous ? previous[0]-previous[1] : 0;
    return {changes,gap,lagging:gap>0?1:0,confirmed:Math.abs(gap)>=10 && Math.abs(previousGap)>=10 && Math.sign(gap)===Math.sign(previousGap)};
  }
  function balanceFocus(){
    return Object.entries(balancePairs).flatMap(([id,pair]) => {
      const methods=model.balance[id] || {};
      // Use the most recently recorded protocol for each pair.
      const method=Object.keys(methods).sort((a,b)=>methods[b][0].day.localeCompare(methods[a][0].day))[0];
      const result=balanceResult(methods[method] || []);
      return result?.confirmed ? [{...pair[result.lagging],gap:Math.abs(result.gap),kind:'balance'}] : [];
    }).sort((a,b)=>b.gap-a.gap);
  }
  function score(test){
    return test.right === test.left ? 0 : (100 * Math.abs(test.left - test.right) / Math.max(test.left,test.right));
  }
  function focusAreas(){
    return Object.entries(benchmarks).flatMap(([id,bench]) => {
      const current = model.tests[id]?.[0];
      const previous = model.tests[id]?.find(test=>test.method===current?.method && test.day!==current.day);
      if(!current || !previous) return [];
      const side = Math.sign(current.left-current.right);
      return score(current)>=10 && score(previous)>=10 && side===Math.sign(previous.left-previous.right)
        ? [{...bench,side, gap:score(current)}] : [];
    }).sort((a,b) => b.gap-a.gap);
  }
  function createPlan(page, random=Math.random){
    const weekly = page === 'weekly';
    const priorities = model.focus ? [...balanceFocus(),...focusAreas()] : [];
    const used = new Set();
    const offset = weekly ? model.cycle : Math.floor(random()*10000);
    const schedule = weekly ? sessions : [model.groups];
    return {
      minutes:model.minutes,equipment:model.equipment,cycle:model.cycle,approved:false,
      days:schedule.map((groups,day) => {
        const missing = [], rows = [], rejected = [];
        const available = priorities.filter(area => groups.includes(area.group) &&
          (model.equipment==='all'||byName(area.name)?.equipment===model.equipment));
        const priorityGroups = new Set(available.map(area=>area.group));
        const ordered = [...groups].sort((a,b)=>Number(priorityGroups.has(b))-Number(priorityGroups.has(a)));
        for(const group of ordered){
          const priority = available.find(area=>area.group===group && !used.has(area.name)
            && (!weekly || area.name!=='Seated Leg Curl' || day===1)
            && (!weekly || area.name!=='Leg Extension' || day===0));
          const focusEx = priority && byName(priority.name);
          const options = weekly && day===1 && group==='legs'
            ? ['Seated Leg Curl','Leg Curl (Lying/Seated)','Romanian Deadlift','Nordic Hamstring Curl'].map(byName)
              .filter(ex=>ex && !used.has(ex.name) && (model.equipment==='all'||model.equipment===ex.equipment))
            : [];
          const ex = focusEx || options[offset%(options.length||1)] || choose(group,used,rejected,model.equipment,offset+day);
          if(!ex){ missing.push(group); continue; }
          const row = prescribe(ex,group,2);
          if(focusEx===ex){
            if(priority.kind==='balance') row.balanceFocus=ex.name;
            else row.focusSide=priority.side>0?'right':'left';
          }
          if(estimate([...rows,row])>model.minutes){ missing.push(group); continue; }
          rows.push(row);
          used.add(ex.name);
        }
        // Add upper-body volume after weekly coverage. Custom sessions add a balanced second pass.
        if(weekly){
          for(const row of rows.filter(row=>upper(row.group)||row.balanceFocus).slice(0,3)){
            row.sets++;
            if(estimate(rows)>model.minutes) row.sets--;
          }
        } else {
          for(let sets=3;sets<=model.sets;sets++){
            for(let i=0;i<rows.length;i++){
              const row=rows[i];
              if(row.sets!==sets-1) continue;
              const upgraded={...row,...prescribe(byName(row.name),row.group,sets)};
              if(estimate(rows.map((item,j)=>i===j?upgraded:item))<=model.minutes) rows[i]=upgraded;
            }
          }
        }
        if(!weekly && !missing.length){
          for(const group of ordered){
            const ex = choose(group,used,rejected,model.equipment,offset+1);
            if(!ex) continue;
            const row = prescribe(ex,group,model.sets);
            if(estimate([...rows,row])>model.minutes) continue;
            rows.push(row);
            used.add(ex.name);
          }
        }
        return {rows,missing,rejected};
      })
    };
  }
  function swap(plan,day,index){
    const target = plan.days[day], old = target.rows[index];
    const used = new Set(plan.days.flatMap(item=>item.rows.map(row=>row.name)));
    const blocked = [...target.rejected,old.name];
    const equipment = plan.equipment;
    for(const ex of exercisePool(old.group,used,blocked,equipment)){
      const row = prescribe(ex,old.group,old.sets);
      if(estimate(target.rows.map((item,i)=>i===index?row:item))>plan.minutes) continue;
      target.rejected.push(old.name);
      target.rows[index]=row;
      return true;
    }
    return false;
  }
  const selected = (value,current) => value===current?' selected':'';
  function options(values,current){
    return values.map(([value,label])=>`<option value="${value}"${selected(value,current)}>${label}</option>`).join('');
  }
  function navigation(nav,page){
    nav.innerHTML = tabs().map(([id,label])=>`<a href="#${id}"${page===id?' aria-current="page"':''}>${label}</a>`).join('');
  }
  function planForm(page){
    return `<form class="training-panel" data-training-form="plan">
      ${page==='workout'?`<fieldset><legend>${L('Muscle groups','Spiergroepen')}</legend><div class="training-picks">${GROUPS.map(g=>`<label><input type="checkbox" name="groups" value="${g.id}"${model.groups.includes(g.id)?' checked':''}> ${groupName(g)}</label>`).join('')}</div></fieldset>`:''}
      <div class="training-options">
        <label>${L('Minutes per session','Minuten per sessie')}<input type="number" name="minutes" min="15" max="120" step="1" value="${model.minutes}" required></label>
        <label>${L('Equipment','Uitrusting')}<select name="equipment">${options([['all',L('All','Alles')],...Object.keys(EQUIPMENT).map(eq=>[eq,eqLabel(eq)])],model.equipment)}</select></label>
        ${page==='workout'?`<label>${L('Preferred sets','Voorkeur sets')}<select name="sets">${options([[2,'2'],[3,'3'],[4,'4']],model.sets)}</select></label>`:''}
      </div>
      <label><input type="checkbox" name="focus"${model.focus?' checked':''}> ${L('Use confirmed strength-test focus areas','Gebruik bevestigde aandachtspunten uit de krachttest')}</label>
      <div><button class="primary">${L('Generate proposal','Maak een voorstel')}</button></div>
    </form>`;
  }
  function planView(plan,page){
    if(!plan) return '';
    const weekly = page==='weekly';
    return `<section class="training-panel">
      <h2>${plan.approved?L('Approved plan','Goedgekeurd schema'):L('Proposed plan','Voorgesteld schema')}${weekly?` · ${L('Rotation','Rotatie')} ${plan.cycle+1}`:''}</h2>
      <p>${L('Start with 8 min of warm-up and lighter practice sets. Use a load that leaves about 2–3 good reps in reserve. Times include rest and transitions.','Begin met 8 min opwarmen en lichte oefensets. Kies een gewicht waarbij je nog zo’n 2–3 goede herhalingen overhoudt. De tijd omvat rust en wissels.')}</p>
      ${plan.days.map((day,i)=>`<h3>${weekly?`${L('Day','Dag')} ${i+1} · `:''}~${estimate(day.rows)} / ${plan.minutes} min</h3>
        ${day.missing.length?`<p class="training-status">${L('Not covered with this time and equipment','Niet opgenomen met deze tijd en uitrusting')}: ${day.missing.map(groupLabel).join(', ')}.</p>`:''}
        <ul class="training-list">${day.rows.map((row,j)=>{
          const ex=byName(row.name);
          if(!ex) return '';
          return `<li class="training-row"><img src="images/studio/${assetSlug(ex.name)}.webp" width="56" height="70" loading="lazy" alt="">
          <div><strong>${ex.name}</strong><br><small>${groupLabel(row.group)} · ${row.sets} × ${row.reps} ${row.hold?'s':L('reps','herh.')}${row.unilateral?L(' per side',' per kant'):''} · ${row.rest}s ${L('rest','rust')}</small>
          ${row.focusSide?`<br><small>${row.focusSide==='left'?L('Test focus: start on the left.','Testfocus: begin links.'):L('Test focus: start on the right.','Testfocus: begin rechts.')}</small>`:''}
          ${row.balanceFocus?`<br><small>${L('Prioritized from your balance test','Prioriteit op basis van je balanstest')}</small>`:''}</div>
          ${plan.approved?'':`<div class="training-actions"><button type="button" data-action="swap" data-day="${i}" data-index="${j}" aria-label="${L('Replace','Vervang')} ${ex.name}">${L('Replace','Vervang')}</button><button type="button" data-action="remove" data-day="${i}" data-index="${j}" aria-label="${L('Remove','Verwijder')} ${ex.name}">${L('Remove','Verwijder')}</button></div>`}
          <details><summary>${L('Technique and saved weight','Techniek en opgeslagen gewicht')}</summary><p>${exCue(ex)}</p>${weightTracker(ex)}</details></li>`;
        }).join('')}</ul>`).join('')}
      <div class="training-actions">
        ${plan.approved?`<button data-action="edit">${L('Edit plan','Schema aanpassen')}</button>`:`<button class="primary" data-action="approve"${plan.days.some(day=>!day.rows.length)?' disabled':''}>${L('Approve and save','Goedkeuren en bewaren')}</button>`}
        ${weekly&&plan.approved?`<button data-action="rotate">${L('Propose next rotation','Stel volgende rotatie voor')}</button>`:''}
        ${!plan.approved&&model.saved[page]?`<button data-action="restore">${L('Open saved plan','Open bewaard schema')}</button>`:''}
      </div>
    </section>`;
  }
  const methodOptions = () => options([['submax',L('8 controlled reps','8 gecontroleerde herhalingen')],['max',L('Log a measured 1RM','Gemeten 1RM invoeren')]],model.method);
  const signed = value => `${value>0?'+':''}${value.toFixed(1)}%`;
  function balanceView(){
    const pair=balancePairs[model.pair];
    const history=model.balance[model.pair]?.[model.method] || [];
    const result=balanceResult(history);
    return `<section class="training-panel">
      <p>${L('Use the same machines, settings, range of motion and method at each check-in. Record both exercises under similar conditions. If you change machines, start a new baseline.','Gebruik bij elke meting dezelfde toestellen, instellingen, bewegingsuitslag en methode. Meet beide oefeningen onder vergelijkbare omstandigheden. Begin met een nieuwe nulmeting als je van toestel wisselt.')}</p>
      <form class="training-panel" data-training-form="balance">
        <div class="training-options">
          <label>${L('Muscle groups','Spiergroepen')}<select name="pair">${options(Object.entries(balancePairs).map(([id,targets])=>[id,pairLabel(targets)]),model.pair)}</select></label>
          <label>${L('Method','Methode')}<select name="method">${methodOptions()}</select></label>
        </div>
        <p>${model.method==='max'?L('Enter already measured one-rep maxima. Use appropriate supervision and safety equipment for maximal testing.','Vul al gemeten maxima voor één herhaling in. Gebruik passende begeleiding en veiligheidsmateriaal bij maximale tests.'):L('After warming up, enter the load for eight controlled reps with about two reps left in reserve. Stop if you feel pain.','Warm op en noteer het gewicht voor acht gecontroleerde herhalingen met ongeveer twee herhalingen over. Stop bij pijn.')}</p>
        <div class="training-options">${pair.map((target,i)=>`<label><strong>${targetLabel(target)}</strong><small>${target.name}</small><input type="number" name="${i?'second':'first'}" min="0.01" max="500" step="any" required aria-label="${targetLabel(target)} (kg)"><small>kg</small></label>`).join('')}</div>
        ${history.length?`<label><input type="checkbox" name="baseline"> ${L('Use this entry as a new baseline and archive the previous series','Gebruik deze meting als nieuwe nulmeting en archiveer de vorige reeks')}</label>`:''}
        <div><button class="primary">${L('Save measurement','Bewaar meting')}</button></div>
      </form>
      <h2>${L('Progress since baseline','Vooruitgang sinds de nulmeting')}</h2>
      ${result?`<ul class="training-list">${pair.map((target,i)=>`<li>${targetLabel(target)} · ${signed(result.changes[i])}</li>`).join('')}</ul>
        <p>${result.confirmed?L('Training focus','Trainingsfocus')+': '+targetLabel(pair[result.lagging])+'.'
          : Math.abs(result.gap)>=10?L('Retest to see if the difference persists.','Meet opnieuw om te zien of het verschil aanhoudt.')
          :L('The two exercises are progressing at a similar rate by this check.','Volgens deze meting verloopt de vooruitgang bij beide oefeningen ongeveer gelijk.')}</p>`
        :`<p>${history.length?L('Baseline saved. Log another day to compare progress.','Nulmeting bewaard. Meet op een andere dag om je vooruitgang te vergelijken.'):L('Log both exercises to set your baseline.','Meet beide oefeningen om je nulmeting vast te leggen.')}</p>`}
      <p>${L('The planner flags a focus after two retests show a gap of at least 10 percentage points in the same direction. This is a planning rule. Machine loads cannot establish an ideal strength ratio or diagnose a muscle imbalance.','Het schema geeft een aandachtspunt zodra twee hertests een verschil van minstens 10 procentpunten in dezelfde richting tonen. Dit is een planningsregel. Machinegewichten geven geen ideale krachtverhouding of diagnose van spierdisbalans.')}</p>
      ${history.length?`<details><summary>${L('Measurement history','Meetgeschiedenis')}</summary><ul>${history.map(test=>`<li>${test.day} · ${test.first} kg / ${test.second} kg</li>`).join('')}</ul></details>`:''}
      ${(model.balanceArchive[model.pair]?.[model.method] || []).map((series,i)=>`<details><summary>${L('Archived series','Gearchiveerde reeks')} ${i+1}</summary><ul>${series.map(test=>`<li>${test.day} · ${test.first} kg / ${test.second} kg</li>`).join('')}</ul></details>`).join('')}
      <p><a href="https://pubmed.ncbi.nlm.nih.gov/32681399/">${L('Research on repeatability of strength tests','Onderzoek naar herhaalbaarheid van krachtmetingen')}</a></p>
    </section>`;
  }
  function strengthView(){
    const bench = benchmarks[model.test];
    const history = (model.tests[model.test] || []).filter(test=>test.method===model.method);
    const maximum = model.method==='max';
    const average = test => (test.left+test.right)/2;
    const trend = history.length>1 ? average(history[0])-average(history[1]) : null;
    const confirmation=focusAreas();
    return `<section class="training-panel">
      <p>${L('Compare left and right on the same exercise, with the same setup, range and tempo. Alternate which side goes first on the retest. Spread the tests across sessions if needed.','Vergelijk links en rechts bij dezelfde oefening, met dezelfde instelling, bewegingsuitslag en hetzelfde tempo. Begin bij de hertest met de andere kant. Spreid de tests zo nodig over meerdere sessies.')}</p>
      <form class="training-panel" data-training-form="strength">
        <div class="training-options"><label>${L('Exercise','Oefening')}<select name="test">${options(Object.entries(benchmarks).map(([id,b])=>[id,b.name]),model.test)}</select></label>
        <label>${L('Method','Methode')}<select name="method">${methodOptions()}</select></label></div>
        <p>${maximum?L('Enter an already measured one-rep maximum per side. Use appropriate supervision and safety equipment for maximal testing.','Vul per kant een al gemeten maximum voor één herhaling in. Gebruik passende begeleiding en veiligheidsmateriaal bij maximale tests.'):L('After warming up, record the load per side for 8 clean reps with about 2 reps left in reserve. Rest between sides and stop if you feel pain.','Warm op en noteer per kant het gewicht voor 8 nette herhalingen, met ongeveer 2 herhalingen over. Rust tussen beide kanten en stop bij pijn.')}</p>
        <div class="training-options">${['left','right'].map(side=>`<label>${side==='left'?L('Left','Links'):L('Right','Rechts')} (kg)<input name="${side}" type="number" min="0.01" step="any" max="500" required></label>`).join('')}</div>
        <div><button class="primary">${L('Save test','Bewaar test')}</button></div>
      </form>
      ${history.length?`<h2>${bench.name} · ${maximum?'1RM':L('8 reps','8 herh.')}</h2>
        <p>${L('Difference as a percentage of the higher load.','Verschil als percentage van het hoogste gewicht.')}</p>
        <ul class="training-list">${history.map(test=>`<li>${test.day} · ${L('Left','Links')} ${test.left} kg · ${L('Right','Rechts')} ${test.right} kg · ${score(test).toFixed(1)}%</li>`).join('')}</ul>
        ${trend===null?'':`<p>${L('Change in average load since the previous comparable test','Verandering in gemiddeld gewicht sinds de vorige vergelijkbare test')}: ${trend>0?'+':''}${trend.toFixed(1)} kg.</p>`}`:''}
      <h2>${L('Training focus','Trainingsfocus')}</h2>
      <p>${L('The planner uses a 10% difference on two separate days with the same method and the same lower-scoring side as a practical retest flag. It is not a clinical threshold. Compare each lift with its own history.','De planner gebruikt 10% verschil op twee verschillende dagen, met dezelfde methode en dezelfde lager scorende kant, als praktisch aandachtspunt. Dit is geen klinische grens. Vergelijk elke oefening met haar eigen verloop.')}</p>
      ${confirmation.length?`<ul>${confirmation.map(area=>`<li>${groupLabel(area.group)} · ${area.name} · ${area.side>0?L('right','rechts'):L('left','links')} ${L('scored lower. Start on that side and match controlled reps on the other side.','scoorde lager. Begin aan die kant en houd het aantal gecontroleerde herhalingen aan beide kanten gelijk.')}</li>`).join('')}</ul>`:`<p>${L('No repeatable left–right focus areas recorded yet.','Er zijn nog geen herhaalbare verschillen tussen links en rechts vastgesteld.')}</p>`}
      <p><a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8488821/">${L('Research on interpreting left–right differences','Onderzoek naar verschillen tussen links en rechts')}</a></p>
    </section>`;
  }
  function render(app,page){
    const title = tabs().find(([id])=>id===page)[1];
    const plan = model.drafts[page] || model.saved[page];
    app.innerHTML = `<div class="training"><h1>${title}</h1>
      ${page==='strength'?`<div class="training-options"><label>${L('Compare','Vergelijk')}<select name="testMode">${options([['sides',L('Left and right','Links en rechts')],['balance',L('Muscle groups','Spiergroepen')]],model.testMode)}</select></label></div>${model.testMode==='balance'?balanceView():strengthView()}`:`${page==='weekly'?`<p>${L('Two full-body sessions on nonconsecutive days. The rotation gives the upper body a few extra sets and spreads smaller muscle groups across both days. Repeat a rotation while it is useful, then generate the next one.','Twee fullbodytrainingen op niet-opeenvolgende dagen. Het bovenlichaam krijgt enkele extra sets en kleinere spiergroepen zijn verdeeld over beide dagen. Herhaal een rotatie zolang die nuttig is en stel daarna de volgende voor.')}</p>`:''}${planForm(page)}${planView(plan,page)}`}
      <p class="training-status" role="status">${model.notice}</p></div>`;
    const root=app.querySelector('.training');
    root.addEventListener('change',event=>{
      if(!['test','method','pair','testMode'].includes(event.target.name)) return;
      model[event.target.name]=event.target.value;
      model.notice='';
      render(app,page);
      app.querySelector(`[name="${event.target.name}"]`).focus();
    });
    root.addEventListener('submit',event=>{
      event.preventDefault();
      const form=new FormData(event.target);
      model.notice='';
      if(event.target.dataset.trainingForm==='plan'){
        model.minutes=Number(form.get('minutes'));
        model.equipment=form.get('equipment');
        model.focus=form.has('focus');
        if(page==='workout'){
          model.groups=form.getAll('groups');
          model.sets=Number(form.get('sets'));
        }
        if(page==='workout'&&!model.groups.length){
          model.notice=L('Choose at least one muscle group.','Kies minstens één spiergroep.');
        } else {
          model.drafts[page]=createPlan(page);
        }
      } else {
        const now=new Date();
        const day=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
        if(event.target.dataset.trainingForm==='balance'){
          const methods=model.balance[model.pair] ??= {};
          const history=methods[model.method] || [];
          const record={day,first:Number(form.get('first')),second:Number(form.get('second'))};
          if(form.has('baseline') && history.length){
            const archived=model.balanceArchive[model.pair] ??= {};
            archived[model.method] = [history,...(archived[model.method] || [])];
            methods[model.method]=[record];
          } else {
            methods[model.method]=[record,...history.filter(test=>test.day!==day)];
          }
        } else {
          const record={day,method:model.method,left:Number(form.get('left')),right:Number(form.get('right'))};
          const history=(model.tests[model.test]||[]).filter(test=>test.day!==day || test.method!==record.method);
          model.tests[model.test]=[record,...history].slice(0,12);
        }
        model.notice=save()?L('Test saved on this device.','Test bewaard op dit toestel.'):L('Storage unavailable. Kept for this session.','Opslag niet beschikbaar. Bewaard voor deze sessie.');
      }
      render(app,page);
    });
    root.addEventListener('click',event=>{
      const button=event.target.closest('button[data-action]');
      if(!button||!plan) return;
      model.notice='';
      const day=Number(button.dataset.day), index=Number(button.dataset.index);
      switch(button.dataset.action){
        case 'swap':
          if(!swap(plan,day,index)) model.notice=L('No unused replacement fits this group, equipment and time.','Er past geen ongebruikt alternatief bij deze spiergroep, uitrusting en tijd.');
          break;
        case 'remove': {
          const target=plan.days[day];
          const [row]=target.rows.splice(index,1);
          target.rejected.push(row.name);
          if(!target.rows.some(item=>item.group===row.group)) target.missing.push(row.group);
          break;
        }
        case 'approve':
          plan.approved=true;
          model.saved[page]=structuredClone(plan);
          delete model.drafts[page];
          model.notice=save()?L('Plan saved on this device.','Schema bewaard op dit toestel.'):L('Storage unavailable. Kept for this session.','Opslag niet beschikbaar. Bewaard voor deze sessie.');
          break;
        case 'edit':
          model.drafts[page]={...structuredClone(plan),approved:false};
          break;
        case 'rotate':
          model.cycle=plan.cycle+1;
          model.minutes=plan.minutes;
          model.equipment=plan.equipment;
          model.drafts[page]=createPlan(page);
          break;
        case 'restore':
          delete model.drafts[page];
          model.cycle=model.saved[page].cycle;
          break;
      }
      render(app,page);
      const next=app.querySelector('.training');
      (next.querySelector(`[data-action="${button.dataset.action}"][data-day="${day}"][data-index="${index}"]`)
        || next.querySelector('[data-action="approve"]:enabled, [data-action="edit"], button.primary'))?.focus();
    });
  }
  return {navigation,render};
})();
