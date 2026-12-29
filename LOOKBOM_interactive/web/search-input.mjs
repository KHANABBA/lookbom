/**
 * Committed search text and debounced result updates, without owning any DOM.
 * Callbacks must update state/results only; this controller never replaces the
 * input, changes its value, moves focus, or restores a stale caret position.
 */
export function createSearchInputController({onQuery,onResults,delay=180,timers=globalThis}={}) {
  if(typeof onQuery!=='function'||typeof onResults!=='function'||!Number.isFinite(delay)||delay<0||typeof timers?.setTimeout!=='function'||typeof timers?.clearTimeout!=='function')throw new TypeError('invalid_search_input_options');
  let disposed=false,composing=false,timer=null,pendingQuery=null,committedQuery,lastResults,generation=0;
  const valueOf=eventOrString=>typeof eventOrString==='string'?eventOrString:typeof eventOrString?.currentTarget?.value==='string'?eventOrString.currentTarget.value:typeof eventOrString?.target?.value==='string'?eventOrString.target.value:null;
  function cancelPending(){
    generation++;
    if(timer!==null)timers.clearTimeout(timer);
    timer=null;pendingQuery=null;
  }
  function commit(query){
    if(disposed||query===null)return false;
    const changed=query!==committedQuery;
    if(changed){
      cancelPending();committedQuery=query;
      const token=generation;
      onQuery(query);
      // A callback may dispose or synchronously commit a newer query.
      if(disposed||generation!==token||committedQuery!==query)return changed;
    }else if(pendingQuery===query)return false;
    if(lastResults===query)return changed;
    const token=++generation;pendingQuery=query;
    timer=timers.setTimeout(()=>{
      if(disposed||composing||generation!==token||committedQuery!==query)return;
      timer=null;pendingQuery=null;lastResults=query;
      onResults(query);
    },delay);
    return true;
  }
  function compositionstart(){
    if(disposed)return false;
    composing=true;cancelPending();return true;
  }
  function input(eventOrString){
    if(disposed)return false;
    if(composing||eventOrString?.isComposing===true){cancelPending();return false;}
    return commit(valueOf(eventOrString));
  }
  function compositionend(eventOrString){
    if(disposed)return false;
    composing=false;return commit(valueOf(eventOrString));
  }
  function dispose(){
    if(disposed)return;
    disposed=true;composing=false;cancelPending();committedQuery=lastResults=undefined;
  }
  return Object.freeze({compositionstart,input,compositionend,dispose});
}
