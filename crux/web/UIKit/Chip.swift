import Foundation
/// Only enough of Apple's graphics library for the game to ask whether there is any. In a browser there isn't: js/gpu does that work.
public protocol MTLDevice: AnyObject {}
public protocol MTLTexture: AnyObject { var width: Int { get }; var height: Int { get } }
public protocol MTLBuffer: AnyObject {}
