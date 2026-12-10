// The shared page still sets the animation delay and accessibility targets.
// Hand the exact destination to the native host after that delay.
MotionApp.prototype.launch = function (id) {
  if (!Object.prototype.hasOwnProperty.call(routes, id)) return;
  this.save();
  this.tell('若未打开' + names[id], 6, routes[id]);
  window.webkit.messageHandlers.identityCode.postMessage({action: 'open', value: routes[id]});
};
