"use strict";

// A baked terrain group has an authored ground point independent of its
// transparent image bounds. Both the image and anchor move with its collider.
cc.Class({
  extends: cc.Component,
  properties: { ground: cc.Node, artwork: cc.Node, frontOfBuildings: false, objectLayerOrder: -1, groundOnly: false, orderedGround: false, groundCoverage: "" },
  onLoad: function () {
    if (this.orderedGround) {
      this.node._depthMapFlat = true;
      if (this.groundCoverage) this.node._depthGroundCoverage = JSON.parse(this.groundCoverage);
    }
    if (this.groundOnly && !this.orderedGround) this.node._depthGroundVisual = true;
    else this.node._depthMapObject = true;
    this.node._depthMapForeground = !!this.frontOfBuildings;
    if ((!this.groundOnly || this.orderedGround) && this.objectLayerOrder >= 0) this.node._depthLayerOrder = this.objectLayerOrder * 2 + 1;
    if (this.ground) this.node._depthGround = this.ground;
  },
  onDestroy: function () {
    if (this.node._depthGround === this.ground) delete this.node._depthGround;
    delete this.node._depthMapObject;
    if (this.groundOnly && !this.orderedGround) delete this.node._depthGroundVisual;
    delete this.node._depthMapFlat;
    delete this.node._depthGroundCoverage;
    delete this.node._depthMapForeground;
    delete this.node._depthLayerOrder;
  }
});
