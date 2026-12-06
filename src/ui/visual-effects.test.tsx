import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {api} from '../native';
import {VisualEffectsTab,VisualizerButton} from './visual-effects';
const state=vi.hoisted(()=>({start:vi.fn(),stop:vi.fn(),dispose:vi.fn(),update:vi.fn(),construct:vi.fn()}));
vi.mock('../native',()=>({native:true,api:{windowFullscreen:vi.fn(),enterFullscreen:vi.fn(),exitFullscreen:vi.fn()}}));
vi.mock('@tauri-apps/api/event',()=>({listen:async()=>()=>{}}));
beforeEach(()=>{vi.mocked(api.windowFullscreen).mockResolvedValue(false);vi.mocked(api.enterFullscreen).mockResolvedValue();vi.mocked(api.exitFullscreen).mockResolvedValue();});
vi.mock('../visualizer/audio-analyzer',()=>({audioAnalyzer:{subscribe:(listener:(status:string)=>void)=>{state.start();listener('live');return state.stop;}}}));
vi.mock('../visualizer/engine',()=>({VisualizerEngine:class{constructor(){state.construct();}update=state.update;dispose=state.dispose;}}));
afterEach(()=>{cleanup();vi.clearAllMocks();localStorage.clear();vi.restoreAllMocks();});

it('shows only Lyrics and Fullscreen in the dock and changes effect in place, without recreating audio analysis or graphics',()=>{
 const {rerender}=render(<VisualEffectsTab mode="smoke"/>);expect(screen.getByRole('status')).toHaveTextContent('');expect(screen.getByRole('status')).toHaveClass('visual-status--empty');
 expect(within(screen.getByRole('group',{name:'Visual controls'})).getAllByRole('button').map(button=>button.getAttribute('aria-label')??button.textContent)).toEqual(['Lyrics','Fullscreen visual']);
 expect(screen.queryByRole('button',{name:/Visual effect/})).not.toBeInTheDocument();
 rerender(<VisualEffectsTab mode="prism"/>);
 expect(screen.getByRole('img',{name:'Kaleido prism music visualization'})).toBeInTheDocument();
 expect(state.update).toHaveBeenLastCalledWith({mode:'prism',lyrics:false},false);
 expect(state.start).toHaveBeenCalledTimes(1);expect(state.construct).toHaveBeenCalledTimes(1);expect(state.dispose).not.toHaveBeenCalled();
 cleanup();expect(state.stop).toHaveBeenCalledTimes(1);expect(state.dispose).toHaveBeenCalledTimes(1);
});
it('restores the saved mode when no mode is given',()=>{
 localStorage.setItem('muse.visual-effects.v2',JSON.stringify({mode:'prism',lyrics:true}));render(<VisualEffectsTab/>);
 expect(screen.getByRole('img',{name:'Kaleido prism music visualization'})).toBeInTheDocument();
});
it('toggles the visual from the waveform and picks effects from the chevron menu',async()=>{
 const user=userEvent.setup(),active=vi.fn(),mode=vi.fn();
 const {rerender}=render(<VisualizerButton active={false} mode="smoke" onActiveChange={active} onModeChange={mode}/>);
 const toggle=screen.getByRole('button',{name:'Visualizer'});expect(toggle).toHaveAttribute('aria-pressed','false');
 await user.click(toggle);expect(active).toHaveBeenLastCalledWith(true);
 const picker=screen.getByRole('button',{name:'Visual effect: Swirling smoke'});expect(picker).toHaveAttribute('aria-haspopup','menu');expect(picker).toHaveAttribute('aria-expanded','false');
 await user.click(picker);
 const menu=screen.getByRole('menu',{name:'Visual effect'});
 expect(within(menu).getAllByRole('menuitemradio').map(item=>item.textContent)).toEqual(['Swirling smoke','Rising mist','Kaleido prism','Colour powder','Oil painting','MIDI pads']);
 expect(within(menu).getByRole('menuitemradio',{name:'Swirling smoke'})).toHaveAttribute('aria-checked','true');expect(within(menu).getByRole('menuitemradio',{name:'Swirling smoke'})).toHaveFocus();
 await user.keyboard('{ArrowDown}{ArrowDown}');expect(within(menu).getByRole('menuitemradio',{name:'Kaleido prism'})).toHaveFocus();
 active.mockClear();await user.keyboard('{Enter}');
 expect(mode).toHaveBeenLastCalledWith('prism');expect(active).toHaveBeenCalledWith(true);
 expect(screen.queryByRole('menu')).not.toBeInTheDocument();expect(picker).toHaveFocus();
 rerender(<VisualizerButton active mode="prism" onActiveChange={active} onModeChange={mode}/>);
 expect(screen.getByRole('button',{name:'Visualizer'})).toHaveAttribute('aria-pressed','true');
 await user.click(screen.getByRole('button',{name:'Visual effect: Kaleido prism'}));await user.keyboard('{Escape}');
 expect(screen.queryByRole('menu')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Visual effect: Kaleido prism'})).toHaveFocus();
 await user.click(screen.getByRole('button',{name:'Visual effect: Kaleido prism'}));await user.click(document.body);expect(screen.queryByRole('menu')).not.toBeInTheDocument();
 active.mockClear();await user.click(screen.getByRole('button',{name:'Visual effect: Kaleido prism'}));await user.click(screen.getByRole('menuitemradio',{name:'Rising mist'}));
 expect(mode).toHaveBeenLastCalledWith('mist');expect(active).not.toHaveBeenCalled();
});
it('dims the visual while lyrics are on',()=>{
 const {rerender}=render(<VisualEffectsTab lyrics={false}/>);expect(screen.getByRole('region',{name:'Visual effects'})).not.toHaveClass('visual-effects--lyrics');
 rerender(<VisualEffectsTab lyrics/>);expect(screen.getByRole('region',{name:'Visual effects'})).toHaveClass('visual-effects--lyrics');
});
it('reports the Lyrics toggle and H to the page, and ignores keys typed into fields',async()=>{
 const lyrics=vi.fn(),hide=vi.fn();const user=userEvent.setup();render(<><input aria-label="Search"/><VisualEffectsTab lyrics={false} onLyricsChange={lyrics} onToggleHidden={hide}/></>);
 const toggle=screen.getByRole('button',{name:'Lyrics'});expect(toggle).toHaveAttribute('aria-pressed','false');await user.click(toggle);expect(lyrics).toHaveBeenCalledWith(true);
 await user.keyboard('h');expect(hide).toHaveBeenCalledTimes(1);
 await user.click(screen.getByRole('textbox',{name:'Search'}));await user.keyboard('h');expect(hide).toHaveBeenCalledTimes(1);
});
it('stops native analysis and graphics while the document is hidden and resumes on return',async()=>{
 render(<VisualEffectsTab/>);vi.spyOn(document,'hidden','get').mockReturnValue(true);fireEvent(document,new Event('visibilitychange'));
 await waitFor(()=>expect(state.dispose).toHaveBeenCalledTimes(1));expect(state.stop).toHaveBeenCalledTimes(1);
 vi.spyOn(document,'hidden','get').mockReturnValue(false);fireEvent(document,new Event('visibilitychange'));await waitFor(()=>expect(state.start).toHaveBeenCalledTimes(2));
});
it('promotes the same canvas to fullscreen with F and the button, then closes with focus restoration and no engine reset',async()=>{
 const user=userEvent.setup();render(<VisualEffectsTab/>);
 await user.click(screen.getByRole('button',{name:'Fullscreen visual'}));
 expect(screen.getByRole('dialog',{name:'Fullscreen visual effects'})).toHaveClass('visual-effects--fullscreen');expect(api.enterFullscreen).toHaveBeenCalledTimes(1);
 await user.click(screen.getByRole('button',{name:'Close fullscreen visual'}));await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Fullscreen visual effects'})).not.toBeInTheDocument());
 expect(api.exitFullscreen).toHaveBeenCalledTimes(1);expect(screen.getByRole('button',{name:'Fullscreen visual'})).toHaveFocus();
 await user.keyboard('f');await waitFor(()=>expect(screen.getByRole('dialog',{name:'Fullscreen visual effects'})).toBeInTheDocument());
 await user.keyboard('f');await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Fullscreen visual effects'})).not.toBeInTheDocument());
 expect(state.construct).toHaveBeenCalledTimes(1);expect(state.stop).not.toHaveBeenCalled();
});
it('handles Escape and preserves a pre-existing native fullscreen window',async()=>{
 vi.mocked(api.windowFullscreen).mockResolvedValue(true);const user=userEvent.setup();render(<VisualEffectsTab/>);await user.click(screen.getByRole('button',{name:'Fullscreen visual'}));
 fireEvent(screen.getByRole('dialog',{name:'Fullscreen visual effects'}),new Event('cancel',{cancelable:true}));await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Fullscreen visual effects'})).not.toBeInTheDocument());expect(api.enterFullscreen).not.toHaveBeenCalled();expect(api.exitFullscreen).not.toHaveBeenCalled();
});
it('restores the inline visual and reports failure when native fullscreen entry fails',async()=>{
 vi.mocked(api.enterFullscreen).mockRejectedValueOnce('unavailable');const user=userEvent.setup();render(<VisualEffectsTab/>);await user.click(screen.getByRole('button',{name:'Fullscreen visual'}));await waitFor(()=>expect(screen.queryByRole('dialog',{name:'Fullscreen visual effects'})).not.toBeInTheDocument());expect(screen.getByRole('alert')).toHaveTextContent('Could not open fullscreen');expect(screen.getByRole('button',{name:'Fullscreen visual'})).toBeEnabled();
});
it('ignores F and H while another dialog is open',async()=>{
 const hide=vi.fn();const user=userEvent.setup();render(<><dialog open aria-label="Add to playlist"><button>Mix</button></dialog><VisualEffectsTab onToggleHidden={hide}/></>);
 screen.getByRole('button',{name:'Mix'}).focus();await user.keyboard('f');await user.keyboard('h');
 expect(screen.queryByRole('dialog',{name:'Fullscreen visual effects'})).not.toBeInTheDocument();expect(hide).not.toHaveBeenCalled();expect(api.enterFullscreen).not.toHaveBeenCalled();
});
it('switches to MIDI pads from the menu and renders its stage label in place',async()=>{
 const user=userEvent.setup(),active=vi.fn(),mode=vi.fn();
 render(<VisualizerButton active={false} mode="smoke" onActiveChange={active} onModeChange={mode}/>);
 await user.click(screen.getByRole('button',{name:'Visual effect: Swirling smoke'}));
 await user.click(screen.getByRole('menuitemradio',{name:'MIDI pads'}));
 expect(mode).toHaveBeenLastCalledWith('pads');expect(active).toHaveBeenCalledWith(true);
 render(<VisualEffectsTab mode="pads"/>);
 expect(screen.getByRole('img',{name:'MIDI pads music visualization'})).toBeInTheDocument();
});
