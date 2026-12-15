Object.defineProperty(exports, "__esModule", {
  value: true
});
var $z1NetInterface = require("NetInterface");
var $z1NetManager = require("NetManager");
var $z1NetNode = require("NetNode");
var $z1WebSock = require("WebSock");
var def_SocketMgr = function () {
  function _ctor() {}
  _ctor.getInstance = function () {
    null == this.instance && (this.instance = new _ctor());
    return this.instance;
  };
  _ctor.prototype.startSocket = function (t, e, n, l) {
    var c = this;
    undefined === l && (l = false);
    if (this.netNode && (this.wsUrl !== t || this.roomId !== e || this.appId !== n || this.test !== l)) {
      this.netNode.close();
      this.netNode = null;
    }
    if (!this.netNode) {
      this.wsUrl = t;
      this.roomId = e;
      this.appId = n;
      this.test = l;
      var h = new $z1NetNode.NetNode();
      this.netNode = h;
      var g = new $z1WebSock.WebSock();
      h.init(g, new $z1NetInterface.DefStringProtocol(), null);
      h.setResponeHandler(0, function (t, e) {
        var n = e;
        c.onMsg(n);
      });
      var u = this.wsUrl + "?roomId=" + this.roomId + "&appId=" + this.appId + "&test=" + (l ? "1" : "0");
      var manager = $z1NetManager.NetManager.getInstance();
      manager.setNetNode(h);
      if (!manager.connect({
        url: u,
        autoReconnect: -1
      })) {
        manager.removeNetNode(0);
        this.netNode = null;
      }
    }
  };
  _ctor.prototype.onMsg = function (t) {
    this.onmsgFun && this.onmsgFun(t);
  };
  _ctor.prototype.setOnMsg = function (t) {
    this.onmsgFun = t;
  };
  _ctor.prototype.sendMsg = function (t, e) {
    undefined === e && (e = true);
    var n = {
      data: e ? JSON.stringify(t) : t
    };
    var i = JSON.stringify(n);
    $z1NetManager.NetManager.getInstance().send(i);
  };
  return _ctor;
}();
exports.default = def_SocketMgr;
